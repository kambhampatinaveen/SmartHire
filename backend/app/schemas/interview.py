from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import Field

from app.schemas.common import CamelModel
from app.schemas.dashboard import InterviewOut


class InterviewCreate(CamelModel):
    application_id: UUID
    round: str = Field(..., min_length=1, max_length=120)
    scheduled_at: datetime
    duration_minutes: int = Field(default=45, ge=10, le=480)
    format: Literal["Video Call", "Phone Screen", "On-site"] = "Video Call"
    meeting_link: Optional[str] = Field(default=None, max_length=500)
    interviewer: Optional[str] = Field(default=None, max_length=160)
    location_or_platform: str = Field(default="Google Meet", max_length=160)
    notes: Optional[str] = Field(default=None, max_length=2000)


class InterviewUpdate(CamelModel):
    round: Optional[str] = Field(default=None, min_length=1, max_length=120)
    scheduled_at: Optional[datetime] = None
    duration_minutes: Optional[int] = Field(default=None, ge=10, le=480)
    format: Optional[Literal["Video Call", "Phone Screen", "On-site"]] = None
    meeting_link: Optional[str] = Field(default=None, max_length=500)
    interviewer: Optional[str] = Field(default=None, max_length=160)
    location_or_platform: Optional[str] = Field(default=None, max_length=160)
    notes: Optional[str] = Field(default=None, max_length=2000)
    status: Optional[Literal["upcoming", "completed", "cancelled"]] = None


class InterviewListOut(CamelModel):
    upcoming: List[InterviewOut]
    past: List[InterviewOut]
