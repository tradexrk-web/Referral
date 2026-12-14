from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field


class SendEmailRequest(BaseModel):
    to: EmailStr
    cc: Optional[str] = None
    bcc: Optional[str] = None
    subject: str = Field(min_length=1, max_length=500)
    body_html: str = Field(min_length=1)
    attachment_document_ids: List[int] = Field(default_factory=list)
    save_as_draft: bool = False


class ReferralEmailOut(BaseModel):
    id: int
    referral_id: int
    sender_email: str
    recipient_email: str
    cc_emails: Optional[str]
    bcc_emails: Optional[str]
    subject: str
    body_html: str
    attachment_document_ids: Optional[str]
    delivery_status: str
    error_message: Optional[str]
    sent_by_id: Optional[int]
    sent_by_name: Optional[str] = None
    sent_at: datetime

    model_config = {"from_attributes": True}


class EmailTemplateCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    subject: str = Field(min_length=1, max_length=500)
    body_html: str = Field(min_length=1)


class EmailTemplateUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    subject: Optional[str] = Field(default=None, min_length=1, max_length=500)
    body_html: Optional[str] = Field(default=None, min_length=1)


class EmailTemplateOut(BaseModel):
    id: int
    name: str
    slug: str
    subject: str
    body_html: str
    is_system: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
