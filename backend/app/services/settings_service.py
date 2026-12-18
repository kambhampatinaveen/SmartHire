from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.activity import ActivityLog
from app.models.agent_run import AgentRun
from app.models.application import Application
from app.models.email import EmailDetection, ProcessedEmail
from app.models.gmail_connection import GmailConnection
from app.models.gmail_sync_state import GmailSyncState
from app.models.job_opening import JobOpening
from app.models.notification import Notification
from app.models.user import User
from app.schemas.auth import UserOut
from app.schemas.settings import DataDeletionOut, ProfileUpdateRequest, SettingsOut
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


async def delete_user_synced_data(db: AsyncSession, user: User) -> DataDeletionOut:
    """Disconnect Gmail and delete stored OAuth tokens, synced emails, detections, job openings, and derived rows for user."""
    res_jobs = await db.execute(delete(JobOpening).where(JobOpening.user_id == user.id))
    res_det = await db.execute(delete(EmailDetection).where(EmailDetection.user_id == user.id))
    res_pe = await db.execute(delete(ProcessedEmail).where(ProcessedEmail.user_id == user.id))
    res_apps = await db.execute(
        delete(Application).where(Application.user_id == user.id, Application.source == "gmail")
    )
    res_notif = await db.execute(delete(Notification).where(Notification.user_id == user.id))
    await db.execute(
        delete(ActivityLog).where(
            ActivityLog.user_id == user.id,
            ActivityLog.type == "email_detected",
        )
    )
    await db.execute(delete(AgentRun).where(AgentRun.user_id == user.id))
    await db.execute(delete(GmailSyncState).where(GmailSyncState.user_id == user.id))
    await db.execute(delete(GmailConnection).where(GmailConnection.user_id == user.id))
    await db.commit()

    return DataDeletionOut(
        disconnected=True,
        deleted_processed_emails=res_pe.rowcount or 0,
        deleted_detections=res_det.rowcount or 0,
        deleted_job_openings=res_jobs.rowcount or 0,
        deleted_gmail_applications=res_apps.rowcount or 0,
        deleted_notifications=res_notif.rowcount or 0,
    )
