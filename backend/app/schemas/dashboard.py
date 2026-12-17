from datetime import datetime
from typing import Dict, List, Literal, Optional
from uuid import UUID

from app.schemas.common import CamelModel


class InterviewOut(CamelModel):
    id: UUID
    application_id: UUID
    company: str
    role: str
    round: str
    scheduled_at: datetime
    duration_minutes: int
    format: Literal["Video Call", "Phone Screen", "On-site"]
    meeting_link: Optional[str] = None
    interviewer: Optional[str] = None
    location_or_platform: str
    notes: Optional[str] = None
    status: Literal["upcoming", "completed", "cancelled"]


class ActivityItemOut(CamelModel):
    id: UUID
    title: str
    description: str
    timestamp: datetime
    type: Literal["status_change", "application_added", "interview", "email_detected"]
    application_id: Optional[UUID] = None


class DashboardSummaryOut(CamelModel):
    total_applications: int
    counts_by_status: Dict[str, int]
    upcoming_interviews: List[InterviewOut]
    recent_activity: List[ActivityItemOut]
    pending_email_reviews: int
