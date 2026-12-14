from typing import Optional
from pydantic import BaseModel, Field


class AIGenerateEmailRequest(BaseModel):
    referral_id: int
    prompt: str = Field(min_length=3, max_length=2000)
    tone: str = Field(default="professional")


class AIImproveEmailRequest(BaseModel):
    referral_id: Optional[int] = None
    draft_text: str = Field(min_length=5, max_length=8000)
    instruction: str = Field(default="Make it more professional and concise")


class AIReferralRequest(BaseModel):
    referral_id: int


class AIManagementSummaryRequest(BaseModel):
    period_label: str = Field(default="Last 30 Days")
    direction: Optional[str] = None


class AIResponse(BaseModel):
    available: bool
    content: str
    model: Optional[str] = None
    error: Optional[str] = None
