from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class DocumentOut(BaseModel):
    id: int
    referral_id: int
    file_name: str
    file_size: int
    mime_type: str
    category: str
    is_signed: bool
    version: int
    replaces_document_id: Optional[int]
    is_archived: bool
    uploaded_by_id: Optional[int]
    uploaded_by_name: Optional[str] = None
    uploaded_at: datetime

    model_config = {"from_attributes": True}


class DocumentUpdate(BaseModel):
    category: Optional[str] = None
    is_signed: Optional[bool] = None
