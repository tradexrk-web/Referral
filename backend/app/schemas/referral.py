from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, model_validator

from app.schemas.agent import OutsideAgentCreate, OutsideAgentOut

AGREEMENT_STATUSES = (
    "not_sent",
    "draft",
    "sent_awaiting_signature",
    "partially_signed",
    "fully_signed",
    "declined",
    "expired",
)

REFERRAL_STATUSES = (
    "new",
    "pending",
    "active",
    "under_contract",
    "closed",
    "dead",
    "cancelled",
)


class ReferralCreate(BaseModel):
    direction: str = Field(pattern="^(inbound|outbound)$")
    referral_date: date
    assigned_user_id: Optional[int] = None

    # Either select existing outside_agent_id OR provide new_agent
    outside_agent_id: Optional[int] = None
    new_agent: Optional[OutsideAgentCreate] = None

    client_full_name: str = Field(min_length=2, max_length=255)
    client_phone: Optional[str] = Field(default=None, max_length=50)
    client_email: Optional[EmailStr] = None
    referral_type: str = Field(default="buyer", pattern="^(buyer|seller|other)$")
    property_address: Optional[str] = Field(default=None, max_length=500)
    target_city: Optional[str] = Field(default=None, max_length=120)
    target_state: Optional[str] = Field(default=None, max_length=50)
    client_notes: Optional[str] = None

    referral_percentage: float = Field(default=25.0, ge=0, le=100)
    expected_sales_price: float = Field(default=0.0, ge=0)
    estimated_commission_rate: float = Field(default=3.0, ge=0, le=100)
    estimated_gross_commission: Optional[float] = Field(default=None, ge=0)
    estimated_referral_fee: Optional[float] = Field(default=None, ge=0)
    expected_closing_date: Optional[date] = None

    agreement_status: str = Field(default="not_sent")
    referral_status: str = Field(default="new")
    agreement_sent_date: Optional[date] = None
    agreement_signed_date: Optional[date] = None
    agreement_expiration_date: Optional[date] = None
    status_reason: Optional[str] = None

    next_followup_date: Optional[date] = None
    followup_notes: Optional[str] = None
    internal_notes: Optional[str] = None
    is_draft: bool = False

    @model_validator(mode="after")
    def validate_agent_and_statuses(self):
        if not self.outside_agent_id and not self.new_agent:
            raise ValueError("Either outside_agent_id or new_agent must be provided")
        if self.agreement_status not in AGREEMENT_STATUSES:
            raise ValueError(f"Invalid agreement_status: {self.agreement_status}")
        if self.referral_status not in REFERRAL_STATUSES:
            raise ValueError(f"Invalid referral_status: {self.referral_status}")
        if self.referral_status in ("dead", "cancelled") and not (self.status_reason and self.status_reason.strip()):
            raise ValueError("A reason is required when marking a referral as dead or cancelled")
        return self


class ReferralUpdate(BaseModel):
    direction: Optional[str] = Field(default=None, pattern="^(inbound|outbound)$")
    referral_date: Optional[date] = None
    assigned_user_id: Optional[int] = None
    outside_agent_id: Optional[int] = None

    client_full_name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    client_phone: Optional[str] = None
    client_email: Optional[EmailStr] = None
    referral_type: Optional[str] = Field(default=None, pattern="^(buyer|seller|other)$")
    property_address: Optional[str] = None
    target_city: Optional[str] = None
    target_state: Optional[str] = None
    client_notes: Optional[str] = None

    referral_percentage: Optional[float] = Field(default=None, ge=0, le=100)
    expected_sales_price: Optional[float] = Field(default=None, ge=0)
    estimated_commission_rate: Optional[float] = Field(default=None, ge=0, le=100)
    estimated_gross_commission: Optional[float] = Field(default=None, ge=0)
    estimated_referral_fee: Optional[float] = Field(default=None, ge=0)
    expected_closing_date: Optional[date] = None

    agreement_status: Optional[str] = None
    referral_status: Optional[str] = None
    agreement_sent_date: Optional[date] = None
    agreement_signed_date: Optional[date] = None
    agreement_expiration_date: Optional[date] = None
    status_reason: Optional[str] = None

    next_followup_date: Optional[date] = None
    followup_notes: Optional[str] = None
    internal_notes: Optional[str] = None
    is_draft: Optional[bool] = None


class StatusPatchRequest(BaseModel):
    agreement_status: Optional[str] = None
    referral_status: Optional[str] = None
    status_reason: Optional[str] = None
    agreement_sent_date: Optional[date] = None
    agreement_signed_date: Optional[date] = None
    agreement_expiration_date: Optional[date] = None


class ReferralOut(BaseModel):
    id: int
    referral_code: str
    direction: str
    referral_date: date
    assigned_user_id: Optional[int]
    assigned_user_name: Optional[str] = None
    outside_agent_id: int
    outside_agent: Optional[OutsideAgentOut] = None

    client_full_name: str
    client_phone: Optional[str]
    client_email: Optional[str]
    referral_type: str
    property_address: Optional[str]
    target_city: Optional[str]
    target_state: Optional[str]
    client_notes: Optional[str]

    referral_percentage: float
    expected_sales_price: float
    estimated_commission_rate: float
    estimated_gross_commission: float
    estimated_referral_fee: float
    expected_closing_date: Optional[date]

    agreement_status: str
    referral_status: str
    agreement_sent_date: Optional[date]
    agreement_signed_date: Optional[date]
    agreement_expiration_date: Optional[date]
    status_reason: Optional[str]

    next_followup_date: Optional[date]
    followup_notes: Optional[str]
    last_contact_date: Optional[datetime]

    internal_notes: Optional[str]
    is_draft: bool
    is_demo: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ReferralNoteCreate(BaseModel):
    content: str = Field(min_length=1)


class ReferralNoteOut(BaseModel):
    id: int
    referral_id: int
    user_id: Optional[int]
    user_name: Optional[str] = None
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ReferralActivityOut(BaseModel):
    id: int
    referral_id: int
    user_id: Optional[int]
    user_name: Optional[str] = None
    action_type: str
    description: str
    metadata_json: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}
