from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.application import ApplicationStatus
from app.schemas.common import CamelModel
from app.schemas.job_opening import JobOpeningItemAI

ClassifierStatusSlug = Literal[
    "applied",
    "shortlisted",
    "interview_scheduled",
    "offered",
    "rejected",
    "other",
]

SLUG_TO_APP_STATUS: dict[str, ApplicationStatus] = {
    "applied": "Applied",
    "shortlisted": "Shortlisted",
    "interview_scheduled": "Interview Scheduled",
    "offered": "Offered",
    "rejected": "Rejected",
    "other": "Applied",
}


class EmailDetectionOut(CamelModel):
    id: UUID
    application_id: Optional[UUID] = None
    company: str
    role: str
    sender_email: str
    subject: str
    snippet: str
    received_at: datetime
    current_status: Optional[ApplicationStatus] = None
    detected_status: ApplicationStatus
    confidence_score: float
    extracted_interview_at: Optional[datetime] = None
    ai_summary: str
    decision: Literal["pending", "confirmed", "edited", "rejected"]
    gmail_message_id: Optional[str] = None
    gmail_thread_id: Optional[str] = None
    rfc822_message_id: Optional[str] = None
    gmail_thread_verified: bool = False


class EmailDetectionEditRequest(CamelModel):
    company: str = Field(..., min_length=1, max_length=120)
    role: str = Field(..., min_length=1, max_length=160)
    detected_status: ApplicationStatus
    extracted_interview_at: Optional[datetime] = None
    ai_summary: str = Field(..., min_length=1, max_length=2000)


class GroqClassificationResult(BaseModel):
    is_job_related: bool
    result_type: Literal["application_update", "job_opening"] = "application_update"
    company_name: Optional[str] = None
    job_role: Optional[str] = None
    status: ClassifierStatusSlug = "other"
    interview_date: Optional[str] = None
    confidence: float = Field(ge=0.0, le=1.0)
    reason: str = Field(default="Recruitment email classification.", max_length=400)
    job_openings: list[JobOpeningItemAI] = Field(default_factory=list)

    def to_application_status(self) -> ApplicationStatus:
        return SLUG_TO_APP_STATUS.get(self.status, "Applied")
