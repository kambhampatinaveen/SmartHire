from datetime import datetime
from typing import Optional

from pydantic import EmailStr, Field

from app.schemas.auth import UserOut
from app.schemas.common import CamelModel


class GmailConnectionOut(CamelModel):
    connected: bool
    email: Optional[str] = None
    last_synced_at: Optional[datetime] = None
    auto_scan_enabled: bool = False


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
