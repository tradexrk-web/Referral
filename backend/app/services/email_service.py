import smtplib
from email.message import EmailMessage
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import OutsideAgent, Referral, ReferralDocument
from app.services.referral_service import get_all_settings_dict


def get_smtp_config(db: Session) -> Dict[str, str]:
    db_settings = get_all_settings_dict(db)
    host = db_settings.get("smtp_host") or settings.SMTP_HOST
    port = db_settings.get("smtp_port") or str(settings.SMTP_PORT)
    user = db_settings.get("smtp_user") or settings.SMTP_USER
    password = db_settings.get("smtp_password") or settings.SMTP_PASSWORD
    from_email = db_settings.get("smtp_from_email") or settings.SMTP_FROM_EMAIL or user
    from_name = db_settings.get("smtp_from_name") or settings.SMTP_FROM_NAME
    use_tls = db_settings.get("smtp_use_tls")
    if use_tls is None or use_tls == "":
        use_tls_bool = settings.SMTP_USE_TLS
    else:
        use_tls_bool = use_tls.lower() in ("true", "1", "yes")

    return {
        "host": host.strip() if host else "",
        "port": int(port) if str(port).isdigit() else 587,
        "user": user.strip() if user else "",
        "password": password or "",
        "from_email": from_email.strip() if from_email else "",
        "from_name": from_name.strip() if from_name else "Sandra Rathe Team",
        "use_tls": use_tls_bool,
        "configured": bool(host and host.strip() and from_email and from_email.strip()),
    }


def render_template_placeholders(
    text: str,
    referral: Referral,
    agent: Optional[OutsideAgent],
) -> str:
    replacements = {
        "{{agent_name}}": agent.full_name if agent else "",
        "{{client_name}}": referral.client_full_name or "",
        "{{brokerage_name}}": agent.brokerage_name if agent else "",
        "{{referral_id}}": referral.referral_code or "",
        "{{referral_percentage}}": f"{referral.referral_percentage:g}",
        "{{referral_date}}": referral.referral_date.isoformat() if referral.referral_date else "",
        "{{property_address}}": referral.property_address or (
            f"{referral.target_city or ''}, {referral.target_state or ''}".strip(", ")
        ),
        "{{expected_closing_date}}": (
            referral.expected_closing_date.isoformat() if referral.expected_closing_date else "TBD"
        ),
    }
    result = text
    for placeholder, value in replacements.items():
        result = result.replace(placeholder, value)
    return result


def send_smtp_email(
    db: Session,
    to_email: str,
    subject: str,
    body_html: str,
    cc: Optional[str] = None,
    bcc: Optional[str] = None,
    attachments: Optional[List[ReferralDocument]] = None,
) -> Tuple[bool, str, str]:
    """
    Sends an HTML email using configured SMTP credentials.
    Returns (success, sender_email, error_message).
    Never simulates success if SMTP is not configured.
    """
    cfg = get_smtp_config(db)
    if not cfg["configured"]:
        return (
            False,
            cfg["from_email"] or "unconfigured",
            "SMTP is not configured. Please configure SMTP settings in Settings or backend .env before sending emails.",
        )

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{cfg['from_name']} <{cfg['from_email']}>"
    msg["To"] = to_email
    if cc:
        msg["Cc"] = cc
    if bcc:
        msg["Bcc"] = bcc

    msg.set_content("Please view this email in an HTML-compatible email client.")
    msg.add_alternative(body_html, subtype="html")

    if attachments:
        for doc in attachments:
            p = Path(doc.file_path)
            if p.exists() and p.is_file():
                data = p.read_bytes()
                maintype, subtype = (doc.mime_type.split("/", 1) if "/" in doc.mime_type else ("application", "pdf"))
                msg.add_attachment(data, maintype=maintype, subtype=subtype, filename=doc.file_name)

    try:
        if cfg["port"] == 465 and not cfg["use_tls"]:
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=20) as server:
                if cfg["user"] and cfg["password"]:
                    server.login(cfg["user"], cfg["password"])
                server.send_message(msg)
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=20) as server:
                server.ehlo()
                if cfg["use_tls"]:
                    server.starttls()
                    server.ehlo()
                if cfg["user"] and cfg["password"]:
                    server.login(cfg["user"], cfg["password"])
                server.send_message(msg)
        return True, cfg["from_email"], ""
    except Exception as exc:
        return False, cfg["from_email"], str(exc)
