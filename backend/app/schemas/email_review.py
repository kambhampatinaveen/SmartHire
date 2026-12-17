from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.application import ApplicationStatus
from app.schemas.common import CamelModel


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


class EmailDetectionEditRequest(CamelModel):
    company: str = Field(..., min_length=1, max_length=120)
    role: str = Field(..., min_length=1, max_length=160)
    detected_status: ApplicationStatus
    extracted_interview_at: Optional[datetime] = None
    ai_summary: str = Field(..., min_length=1, max_length=2000)


class GroqClassificationResult(BaseModel):
    is_recruitment_email: bool
    company: Optional[str] = None
    role: Optional[str] = None
    detected_status: ApplicationStatus = "Applied"
    confidence_score: float = Field(ge=0.0, le=1.0)
    extracted_interview_at: Optional[str] = None
    summary: str = Field(default="Recruitment email detected.", max_length=400)
