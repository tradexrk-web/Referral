from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class PaymentCreate(BaseModel):
    amount: float = Field(gt=0)
    payment_date: date
    payment_method: Optional[str] = Field(default=None, max_length=80)
    reference_number: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = None


class PaymentOut(BaseModel):
    id: int
    commission_id: int
    amount: float
    payment_date: date
    payment_method: Optional[str]
    reference_number: Optional[str]
    notes: Optional[str]
    recorded_by_id: Optional[int]
    created_at: datetime

    model_config = {"from_attributes": True}


class CommissionUpsert(BaseModel):
    expected_sales_price: Optional[float] = Field(default=None, ge=0)
    actual_sales_price: Optional[float] = Field(default=None, ge=0)
    commission_percentage: Optional[float] = Field(default=None, ge=0, le=100)
    gross_commission: Optional[float] = Field(default=None, ge=0)
    referral_percentage: Optional[float] = Field(default=None, ge=0, le=100)
    expected_referral_fee: Optional[float] = Field(default=None, ge=0)
    actual_referral_fee: Optional[float] = Field(default=None, ge=0)
    payment_due_date: Optional[date] = None
    payment_received_date: Optional[date] = None
    payment_status: Optional[str] = Field(
        default=None,
        pattern="^(not_due|pending|partially_paid|paid|overdue|waived)$",
    )
    notes: Optional[str] = None


class CommissionOut(BaseModel):
    id: int
    referral_id: int
    referral_code: Optional[str] = None
    client_full_name: Optional[str] = None
    outside_agent_name: Optional[str] = None
    brokerage_name: Optional[str] = None
    direction: Optional[str] = None
    direction_type: str
    expected_sales_price: float
    actual_sales_price: Optional[float]
    commission_percentage: float
    gross_commission: float
    referral_percentage: float
    expected_referral_fee: float
    actual_referral_fee: Optional[float]
    total_paid: float = 0.0
    outstanding_amount: float = 0.0
    payment_due_date: Optional[date]
    payment_received_date: Optional[date]
    payment_status: str
    notes: Optional[str]
    updated_at: datetime
    payments: List[PaymentOut] = Field(default_factory=list)

    model_config = {"from_attributes": True}
