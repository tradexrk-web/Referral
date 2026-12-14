from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models import Referral, User
from app.schemas.ai import (
    AIGenerateEmailRequest,
    AIImproveEmailRequest,
    AIManagementSummaryRequest,
    AIReferralRequest,
    AIResponse,
)
from app.services.ai_service import (
    generate_email_draft,
    generate_management_summary,
    get_gemini_config,
    improve_email,
    suggest_followup,
    summarize_referral,
)

router = APIRouter(prefix="/ai", tags=["Gemini AI Assistant"])


@router.get("/status")
def get_ai_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    api_key, model = get_gemini_config(db)
    return {"configured": bool(api_key), "model": model}


@router.post("/generate-email", response_model=AIResponse)
def ai_generate_email(
    payload: AIGenerateEmailRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = (
        db.query(Referral)
        .options(joinedload(Referral.outside_agent))
        .filter(Referral.id == payload.referral_id)
        .first()
    )
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")
    ok, content, model, err = generate_email_draft(db, ref, payload.prompt, payload.tone)
    return AIResponse(available=ok, content=content, model=model, error=err)


@router.post("/improve-email", response_model=AIResponse)
def ai_improve_email(
    payload: AIImproveEmailRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ok, content, model, err = improve_email(db, payload.draft_text, payload.instruction, payload.referral_id)
    return AIResponse(available=ok, content=content, model=model, error=err)


@router.post("/summarize-referral", response_model=AIResponse)
def ai_summarize_referral(
    payload: AIReferralRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = db.query(Referral).filter(Referral.id == payload.referral_id).first()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")
    ok, content, model, err = summarize_referral(db, ref)
    return AIResponse(available=ok, content=content, model=model, error=err)


@router.post("/suggest-followup", response_model=AIResponse)
def ai_suggest_followup(
    payload: AIReferralRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = db.query(Referral).filter(Referral.id == payload.referral_id).first()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")
    ok, content, model, err = suggest_followup(db, ref)
    return AIResponse(available=ok, content=content, model=model, error=err)


@router.post("/management-summary", response_model=AIResponse)
def ai_management_summary(
    payload: AIManagementSummaryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Referral).filter(Referral.is_draft.is_(False))
    if payload.direction in ("inbound", "outbound"):
        q = q.filter(Referral.direction == payload.direction)
    refs = q.all()
    stats_text = (
        f"Total: {len(refs)}, "
        f"Inbound: {sum(1 for r in refs if r.direction == 'inbound')}, "
        f"Outbound: {sum(1 for r in refs if r.direction == 'outbound')}, "
        f"Active: {sum(1 for r in refs if r.referral_status == 'active')}, "
        f"Under Contract: {sum(1 for r in refs if r.referral_status == 'under_contract')}, "
        f"Closed: {sum(1 for r in refs if r.referral_status == 'closed')}, "
        f"Dead/Cancelled: {sum(1 for r in refs if r.referral_status in ('dead', 'cancelled'))}, "
        f"Unsigned Agreements: {sum(1 for r in refs if r.agreement_status != 'fully_signed')}, "
        f"Estimated Fees Total: ${sum(r.estimated_referral_fee or 0 for r in refs):,.2f}"
    )
    ok, content, model, err = generate_management_summary(db, stats_text, payload.period_label)
    return AIResponse(available=ok, content=content, model=model, error=err)
