import json
import re
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models import EmailTemplate, Referral, ReferralDocument, ReferralEmail, User
from app.schemas.common import MessageResponse
from app.schemas.email import (
    EmailTemplateCreate,
    EmailTemplateOut,
    EmailTemplateUpdate,
    ReferralEmailOut,
    SendEmailRequest,
)
from app.services.email_service import get_smtp_config, render_template_placeholders, send_smtp_email
from app.services.referral_service import log_activity

router = APIRouter(tags=["Emails & Templates"])


def _to_email_out(e: ReferralEmail) -> ReferralEmailOut:
    out = ReferralEmailOut.model_validate(e)
    out.sent_by_name = e.sent_by.full_name if e.sent_by else None
    return out


@router.get("/referrals/{referral_id}/emails", response_model=List[ReferralEmailOut])
def list_referral_emails(
    referral_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    emails = (
        db.query(ReferralEmail)
        .options(joinedload(ReferralEmail.sent_by))
        .filter(ReferralEmail.referral_id == referral_id)
        .order_by(ReferralEmail.sent_at.desc())
        .all()
    )
    return [_to_email_out(e) for e in emails]


@router.get("/emails/smtp-status")
def get_smtp_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cfg = get_smtp_config(db)
    return {
        "configured": cfg["configured"],
        "from_email": cfg["from_email"],
        "host": cfg["host"],
    }


@router.post("/referrals/{referral_id}/emails/send", response_model=ReferralEmailOut)
def send_referral_email(
    referral_id: int,
    payload: SendEmailRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = (
        db.query(Referral)
        .options(joinedload(Referral.outside_agent))
        .filter(Referral.id == referral_id)
        .first()
    )
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")

    attachments = []
    if payload.attachment_document_ids:
        attachments = (
            db.query(ReferralDocument)
            .filter(
                ReferralDocument.referral_id == referral_id,
                ReferralDocument.id.in_(payload.attachment_document_ids),
            )
            .all()
        )

    rendered_subject = render_template_placeholders(payload.subject, ref, ref.outside_agent)
    rendered_body = render_template_placeholders(payload.body_html, ref, ref.outside_agent)

    if payload.save_as_draft:
        cfg = get_smtp_config(db)
        email_rec = ReferralEmail(
            referral_id=referral_id,
            sender_email=cfg["from_email"] or current_user.email,
            recipient_email=str(payload.to),
            cc_emails=payload.cc,
            bcc_emails=payload.bcc,
            subject=rendered_subject,
            body_html=rendered_body,
            attachment_document_ids=json.dumps([d.id for d in attachments]),
            delivery_status="draft",
            sent_by_id=current_user.id,
        )
        db.add(email_rec)
        db.commit()
        db.refresh(email_rec)
        return _to_email_out(email_rec)

    success, sender_email, err = send_smtp_email(
        db=db,
        to_email=str(payload.to),
        subject=rendered_subject,
        body_html=rendered_body,
        cc=payload.cc,
        bcc=payload.bcc,
        attachments=attachments,
    )

    email_rec = ReferralEmail(
        referral_id=referral_id,
        sender_email=sender_email,
        recipient_email=str(payload.to),
        cc_emails=payload.cc,
        bcc_emails=payload.bcc,
        subject=rendered_subject,
        body_html=rendered_body,
        attachment_document_ids=json.dumps([d.id for d in attachments]),
        delivery_status="sent" if success else "failed",
        error_message=err if not success else None,
        sent_by_id=current_user.id,
    )
    db.add(email_rec)
    if success:
        ref.last_contact_date = datetime.now(timezone.utc)
        log_activity(
            db,
            referral_id,
            current_user.id,
            "email_sent",
            f"Sent email '{rendered_subject}' to {payload.to}",
        )
    else:
        log_activity(
            db,
            referral_id,
            current_user.id,
            "email_failed",
            f"Failed to send email '{rendered_subject}' to {payload.to}: {err}",
        )
    db.commit()
    db.refresh(email_rec)

    if not success:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=err or "Failed to send email via SMTP",
        )
    return _to_email_out(email_rec)


@router.get("/email-templates", response_model=List[EmailTemplateOut])
def list_email_templates(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(EmailTemplate).order_by(EmailTemplate.id.asc()).all()


@router.post("/email-templates", response_model=EmailTemplateOut, status_code=status.HTTP_201_CREATED)
def create_email_template(
    payload: EmailTemplateCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    slug = re.sub(r"[^a-z0-9]+", "-", payload.name.lower()).strip("-")
    if db.query(EmailTemplate).filter((EmailTemplate.name == payload.name) | (EmailTemplate.slug == slug)).first():
        raise HTTPException(status_code=400, detail="An email template with this name already exists")
    tpl = EmailTemplate(
        name=payload.name.strip(),
        slug=slug,
        subject=payload.subject.strip(),
        body_html=payload.body_html,
        is_system=False,
    )
    db.add(tpl)
    db.commit()
    db.refresh(tpl)
    return tpl


@router.put("/email-templates/{template_id}", response_model=EmailTemplateOut)
def update_email_template(
    template_id: int,
    payload: EmailTemplateUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tpl = db.query(EmailTemplate).filter(EmailTemplate.id == template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Template not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(tpl, k, v)
    db.commit()
    db.refresh(tpl)
    return tpl


@router.delete("/email-templates/{template_id}", response_model=MessageResponse)
def delete_email_template(
    template_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tpl = db.query(EmailTemplate).filter(EmailTemplate.id == template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Template not found")
    if tpl.is_system:
        raise HTTPException(status_code=400, detail="System templates cannot be deleted; you may edit them instead")
    db.delete(tpl)
    db.commit()
    return MessageResponse(message="Template deleted")
