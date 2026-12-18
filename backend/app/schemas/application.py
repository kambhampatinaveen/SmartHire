from datetime import date, datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import Field

from app.schemas.common import CamelModel

ApplicationStatus = Literal[
    "Applied",
    "Shortlisted",
    "Interview Scheduled",
    "Offered",
    "Rejected",
]

WorkMode = Literal["Remote", "Hybrid", "On-site"]


class TimelineEventOut(CamelModel):
    id: UUID
    application_id: UUID
    title: str
    description: str
    status: Optional[ApplicationStatus] = None
    source: Literal["manual", "ai_email", "system"]
    occurred_at: datetime


class RelatedEmailOut(CamelModel):
    id: UUID
    application_id: UUID
    from_address: str = Field(..., alias="from", serialization_alias="from")
    subject: str
    snippet: str
    received_at: datetime
    detected_status: Optional[ApplicationStatus] = None
    confidence_score: Optional[float] = None
    gmail_message_id: Optional[str] = None
    gmail_thread_id: Optional[str] = None
    rfc822_message_id: Optional[str] = None
    gmail_thread_verified: bool = False


class ApplicationCreate(CamelModel):
    company: str = Field(..., min_length=1, max_length=120)
    role: str = Field(..., min_length=1, max_length=160)
    location: str = Field(..., min_length=1, max_length=120)
    work_mode: WorkMode = "Hybrid"
    status: ApplicationStatus = "Applied"
    applied_date: date
    salary_range: Optional[str] = Field(default=None, max_length=80)
    job_url: Optional[str] = Field(default=None, max_length=500)
    recruiter_name: Optional[str] = Field(default=None, max_length=120)
    recruiter_email: Optional[str] = Field(default=None, max_length=255)
    notes: str = Field(default="", max_length=5000)


class ApplicationUpdate(CamelModel):
    company: Optional[str] = Field(default=None, min_length=1, max_length=120)
    role: Optional[str] = Field(default=None, min_length=1, max_length=160)
    location: Optional[str] = Field(default=None, min_length=1, max_length=120)
    work_mode: Optional[WorkMode] = None
    status: Optional[ApplicationStatus] = None
    applied_date: Optional[date] = None
    salary_range: Optional[str] = Field(default=None, max_length=80)
    job_url: Optional[str] = Field(default=None, max_length=500)
    recruiter_name: Optional[str] = Field(default=None, max_length=120)
    recruiter_email: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = Field(default=None, max_length=5000)


class ApplicationOut(CamelModel):
    id: UUID
    company: str
    role: str
    location: str
    work_mode: str
    status: ApplicationStatus
    source: str = "manual"
    applied_date: date
    updated_at: datetime
    salary_range: Optional[str] = None
    job_url: Optional[str] = None
    recruiter_name: Optional[str] = None
    recruiter_email: Optional[str] = None
    gmail_message_id: Optional[str] = None
    gmail_thread_id: Optional[str] = None
    rfc822_message_id: Optional[str] = None
    gmail_thread_verified: bool = False
    notes: str
    timeline: List[TimelineEventOut] = Field(default_factory=list)
    related_emails: List[RelatedEmailOut] = Field(default_factory=list)
