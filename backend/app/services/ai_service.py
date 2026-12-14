from typing import Optional, Tuple
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import NotificationLog, Referral, ReferralActivity
from app.services.referral_service import get_all_settings_dict


def get_gemini_config(db: Session) -> Tuple[str, str]:
    db_settings = get_all_settings_dict(db)
    api_key = (db_settings.get("gemini_api_key") or settings.GEMINI_API_KEY or "").strip()
    model = (db_settings.get("gemini_model") or settings.GEMINI_MODEL or "gemini-2.5-flash").strip()
    return api_key, model


def _log_ai_event(db: Session, referral_id: Optional[int], event_type: str, message: str, status: str = "success"):
    db.add(
        NotificationLog(
            referral_id=referral_id,
            channel="ai",
            event_type=event_type,
            message=message[:1000],
            status=status,
            is_read=True,
        )
    )
    db.commit()


def _call_gemini(db: Session, prompt: str, referral_id: Optional[int], event_type: str) -> Tuple[bool, str, str, Optional[str]]:
    api_key, model = get_gemini_config(db)
    if not api_key:
        return (
            False,
            "",
            model,
            "Gemini API key is not configured. Add it in Settings or backend .env to enable AI features.",
        )
    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=model,
            contents=prompt,
        )
        text = (response.text or "").strip()
        _log_ai_event(db, referral_id, event_type, f"Generated AI output ({len(text)} chars)", "success")
        return True, text, model, None
    except Exception as exc:
        err = f"Gemini API error: {str(exc)}"
        _log_ai_event(db, referral_id, event_type, err, "error")
        return False, "", model, err


def generate_email_draft(db: Session, referral: Referral, user_prompt: str, tone: str = "professional"):
    agent_name = referral.outside_agent.full_name if referral.outside_agent else "Partner Agent"
    brokerage = referral.outside_agent.brokerage_name if referral.outside_agent else "Partner Brokerage"
    client_initials = "".join([p[0].upper() + "." for p in (referral.client_full_name or "Client").split()[:2]])
    context = (
        f"You are an assistant for the Sandra Rathe Team (South Florida real estate).\n"
        f"Write a {tone} email to an outside real estate agent.\n"
        f"Context (no sensitive PII):\n"
        f"- Referral Code: {referral.referral_code}\n"
        f"- Direction: {referral.direction}\n"
        f"- Outside Agent: {agent_name} ({brokerage})\n"
        f"- Client Reference: {client_initials}\n"
        f"- Referral Percentage: {referral.referral_percentage}%\n"
        f"- Agreement Status: {referral.agreement_status}\n"
        f"- Referral Status: {referral.referral_status}\n"
        f"- Target Area: {referral.target_city or ''} {referral.target_state or ''}\n\n"
        f"User instruction: {user_prompt}\n\n"
        f"Return clean HTML paragraphs (<p>...</p>) ready for an email body, without markdown fences."
    )
    return _call_gemini(db, context, referral.id, "ai_generate_email")


def improve_email(db: Session, draft_text: str, instruction: str, referral_id: Optional[int] = None):
    prompt = (
        f"You are a professional real estate communications editor for the Sandra Rathe Team.\n"
        f"Instruction: {instruction}\n\n"
        f"Original email draft:\n{draft_text}\n\n"
        f"Return the improved email in clean HTML (<p>...</p>) without markdown code fences."
    )
    return _call_gemini(db, prompt, referral_id, "ai_improve_email")


def summarize_referral(db: Session, referral: Referral):
    activities = (
        db.query(ReferralActivity)
        .filter(ReferralActivity.referral_id == referral.id)
        .order_by(ReferralActivity.created_at.desc())
        .limit(20)
        .all()
    )
    act_lines = "\n".join(
        [f"- [{a.created_at.strftime('%Y-%m-%d')}] {a.action_type}: {a.description}" for a in activities]
    )
    prompt = (
        f"Summarize the current state and history of this real estate referral for the Sandra Rathe Team.\n"
        f"Referral Code: {referral.referral_code} ({referral.direction})\n"
        f"Agreement Status: {referral.agreement_status}\n"
        f"Referral Status: {referral.referral_status}\n"
        f"Expected Closing: {referral.expected_closing_date or 'Not set'}\n"
        f"Recent Activities:\n{act_lines or 'No activities recorded yet.'}\n\n"
        f"Provide a concise 3-5 bullet executive summary."
    )
    return _call_gemini(db, prompt, referral.id, "ai_summarize_referral")


def suggest_followup(db: Session, referral: Referral):
    prompt = (
        f"Based on this referral's current statuses, suggest 2-3 concrete, practical next follow-up actions "
        f"for the Sandra Rathe Team (never suggest automatically changing statuses).\n"
        f"Referral Code: {referral.referral_code} ({referral.direction})\n"
        f"Agreement Status: {referral.agreement_status}\n"
        f"Referral Status: {referral.referral_status}\n"
        f"Next Follow-up Date: {referral.next_followup_date or 'Not scheduled'}\n"
        f"Expected Closing: {referral.expected_closing_date or 'Not set'}\n"
        f"Notes: {referral.followup_notes or 'None'}"
    )
    return _call_gemini(db, prompt, referral.id, "ai_suggest_followup")


def generate_management_summary(db: Session, stats_text: str, period_label: str):
    prompt = (
        f"You are a senior real estate operations analyst for the Sandra Rathe Team.\n"
        f"Write a concise management summary for period: {period_label}.\n"
        f"Live CRM Metrics:\n{stats_text}\n\n"
        f"Highlight key trends, bottlenecks (pending agreements, overdue follow-ups), and actionable focus areas."
    )
    return _call_gemini(db, prompt, None, "ai_management_summary")
