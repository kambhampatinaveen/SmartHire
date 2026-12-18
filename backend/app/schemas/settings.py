from datetime import datetime
from typing import Optional

from pydantic import EmailStr, Field

from app.schemas.auth import UserOut
from app.schemas.common import CamelModel


class GmailConnectionOut(CamelModel):
    connected: bool
    connection_status: str = "disconnected"
    email: Optional[str] = None
    previous_email: Optional[str] = None
    scopes: Optional[str] = None
    last_synced_at: Optional[datetime] = None
    auto_scan_enabled: bool = False
    privacy_consented_at: Optional[datetime] = None
    backfill_status: str = "not_started"
    backfill_total_estimate: int = 0
    backfill_scanned_count: int = 0
    backfill_found_count: int = 0
    backfill_started_at: Optional[datetime] = None
    backfill_completed_at: Optional[datetime] = None
    backfill_last_heartbeat: Optional[datetime] = None
    rate_limit_reset_at: Optional[datetime] = None
    last_error_code: Optional[str] = None
    last_error: Optional[str] = None


class SettingsOut(CamelModel):
    profile: UserOut
    gmail: GmailConnectionOut


class ProfileUpdateRequest(CamelModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    university_or_title: str = Field(..., min_length=1, max_length=120)
    target_role: str = Field(..., min_length=1, max_length=120)
    location: str = Field(..., min_length=1, max_length=120)


class GmailPreferencesUpdate(CamelModel):
    auto_scan_enabled: bool


class GmailAuthUrlOut(CamelModel):
    auth_url: str
    configured: bool


class DataDeletionOut(CamelModel):
    disconnected: bool
    deleted_processed_emails: int
    deleted_detections: int
    deleted_job_openings: int
    deleted_gmail_applications: int
    deleted_notifications: int
