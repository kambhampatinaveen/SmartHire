from datetime import datetime
from typing import Dict, List, Literal, Optional
from uuid import UUID

from app.schemas.common import CamelModel
from app.schemas.settings import GmailConnectionOut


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
    gmail_message_id: Optional[str] = None
    gmail_thread_id: Optional[str] = None
    rfc822_message_id: Optional[str] = None
    gmail_thread_verified: bool = False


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
    new_job_openings_count: int = 0
    gmail_health: Optional[GmailConnectionOut] = None
