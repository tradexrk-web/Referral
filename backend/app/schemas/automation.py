from datetime import date, datetime
from typing import Dict, Optional
from pydantic import BaseModel, Field


class TaskCreate(BaseModel):
    referral_id: int
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    due_date: date
    assigned_user_id: Optional[int] = None


class TaskOut(BaseModel):
    id: int
    referral_id: int
    referral_code: Optional[str] = None
    client_full_name: Optional[str] = None
    outside_agent_name: Optional[str] = None
    title: str
    description: Optional[str]
    task_type: str
    due_date: date
    status: str
    assigned_user_id: Optional[int]
    completed_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class NotificationOut(BaseModel):
    id: int
    referral_id: Optional[int]
    channel: str
    event_type: str
    message: str
    status: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class SettingsUpdateRequest(BaseModel):
    settings: Dict[str, str]
