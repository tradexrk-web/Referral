from datetime import date
from typing import Optional
from pydantic import BaseModel


class ReportFilterRequest(BaseModel):
    direction: Optional[str] = None
    date_from: Optional[date] = None
    date_to: Optional[date] = None
    referral_status: Optional[str] = None
    agreement_status: Optional[str] = None
    outside_agent_id: Optional[int] = None
    brokerage_name: Optional[str] = None
    assigned_user_id: Optional[int] = None
    include_attachments_list: bool = True
