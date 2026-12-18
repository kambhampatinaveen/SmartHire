from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.email import EmailDetection
from app.services.notification_service import create_notification


async def notify_email_detection(
    db: AsyncSession,
    user_id: UUID,
    detection: EmailDetection,
    auto_applied: bool,
    status_changed: bool,
) -> None:
    pct = round(detection.confidence_score * 100)
    if auto_applied and status_changed:
        await create_notification(
            db=db,
            user_id=user_id,
            title=f"{detection.company}: moved to {detection.detected_status}",
            message=f"{detection.ai_summary} ({pct}% confidence)",
            category="ai_update",
            link_to=f"/applications/{detection.application_id}",
            gmail_account_email=detection.gmail_account_email,
            gmail_message_id=detection.gmail_message_id,
            gmail_thread_id=detection.gmail_thread_id,
            rfc822_message_id=detection.rfc822_message_id,
            gmail_thread_verified=detection.gmail_thread_verified,
            commit=False,
        )
    elif not auto_applied:
        await create_notification(
            db=db,
            user_id=user_id,
            title=f"Review AI update for {detection.company}",
            message=f"Suggested {detection.detected_status} ({pct}% confidence). Confirm in Email Review.",
            category="ai_update",
            link_to="/email-review",
            gmail_account_email=detection.gmail_account_email,
            gmail_message_id=detection.gmail_message_id,
            gmail_thread_id=detection.gmail_thread_id,
            rfc822_message_id=detection.rfc822_message_id,
            gmail_thread_verified=detection.gmail_thread_verified,
            commit=False,
        )
