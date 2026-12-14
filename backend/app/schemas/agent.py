from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class OutsideAgentBase(BaseModel):
    full_name: str = Field(min_length=2, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=50)
    email: Optional[EmailStr] = None
    brokerage_name: str = Field(min_length=2, max_length=255)
    brokerage_address: Optional[str] = Field(default=None, max_length=500)
    city: Optional[str] = Field(default=None, max_length=120)
    state: Optional[str] = Field(default=None, max_length=50)
    zip_code: Optional[str] = Field(default=None, max_length=20)
    notes: Optional[str] = None


class OutsideAgentCreate(OutsideAgentBase):
    pass


class OutsideAgentUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=50)
    email: Optional[EmailStr] = None
    brokerage_name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    brokerage_address: Optional[str] = Field(default=None, max_length=500)
    city: Optional[str] = Field(default=None, max_length=120)
    state: Optional[str] = Field(default=None, max_length=50)
    zip_code: Optional[str] = Field(default=None, max_length=20)
    notes: Optional[str] = None


class OutsideAgentOut(OutsideAgentBase):
    id: int
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    inbound_count: int = 0
    outbound_count: int = 0
    active_count: int = 0
    closed_count: int = 0
    dead_count: int = 0

    model_config = {"from_attributes": True}
