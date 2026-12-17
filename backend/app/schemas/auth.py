from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import EmailStr, Field

from app.schemas.common import CamelModel


class RegisterRequest(CamelModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    university_or_title: Optional[str] = Field(default="Job Seeker", max_length=120)
    target_role: Optional[str] = Field(default="Software Engineer", max_length=120)


class LoginRequest(CamelModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserOut(CamelModel):
    id: UUID
    full_name: str
    email: EmailStr
    university_or_title: str
    target_role: str
    location: str
    avatar_initials: str
    email_verified: bool = False
    created_at: datetime


class AuthResponse(CamelModel):
    user: UserOut
