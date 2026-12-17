from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.schemas.auth import UserOut
from app.schemas.settings import ProfileUpdateRequest, SettingsOut
from app.services.auth_service import _compute_initials
from app.services.gmail_service import get_connection_status


async def get_settings_data(db: AsyncSession, user: User) -> SettingsOut:
    gmail = await get_connection_status(db, user)
    return SettingsOut(
        profile=UserOut.model_validate(user),
        gmail=gmail,
    )


async def update_profile(
    db: AsyncSession, user: User, payload: ProfileUpdateRequest
) -> UserOut:
    normalized_email = payload.email.strip().lower()
    if normalized_email != user.email:
        existing = await db.execute(
            select(User).where(User.email == normalized_email, User.id != user.id)
        )
        if existing.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is already associated with another account.",
            )

    user.full_name = payload.full_name.strip()
    user.email = normalized_email
    user.university_or_title = payload.university_or_title.strip()
    user.target_role = payload.target_role.strip()
    user.location = payload.location.strip()
    user.avatar_initials = _compute_initials(payload.full_name)
    user.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(user)
    return UserOut.model_validate(user)
