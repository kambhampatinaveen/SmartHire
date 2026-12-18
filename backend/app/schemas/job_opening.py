from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import CamelModel

JobOpeningSource = Literal["linkedin", "naukri", "unstop", "other"]
JobOpeningStatus = Literal["new", "saved", "dismissed", "applied"]


class JobOpeningItemAI(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    company: str = Field(..., min_length=1, max_length=140)
    location: Optional[str] = Field(default=None, max_length=140)
    source: JobOpeningSource = "other"
    apply_url: str = Field(..., min_length=8, max_length=1000)
    posted_date: Optional[str] = None
    deadline: Optional[str] = None
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)


class JobOpeningOut(CamelModel):
    id: UUID
    source: JobOpeningSource
    title: str
    company: str
    location: Optional[str] = None
    apply_url: str
    posted_at: Optional[datetime] = None
    deadline_at: Optional[datetime] = None
    confidence_score: float
    status: JobOpeningStatus
    application_id: Optional[UUID] = None
    gmail_message_id: Optional[str] = None
    gmail_thread_id: Optional[str] = None
    rfc822_message_id: Optional[str] = None
    gmail_thread_verified: bool = False
    created_at: datetime


class JobOpeningActionRequest(CamelModel):
    status: Literal["new", "saved", "dismissed"]
