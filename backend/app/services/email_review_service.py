from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.activity import ActivityLog
from app.models.application import Application, ApplicationTimelineEvent
from app.models.email import EmailDetection
from app.models.interview import Interview
from app.models.user import User
from app.schemas.email_review import EmailDetectionEditRequest, EmailDetectionOut
from app.services.notification_service import create_notification

STATUS_RANK: dict[str, int] = {
    "Applied": 1,
    "Shortlisted": 2,
    "Interview Scheduled": 3,
    "Offered": 4,
    "Rejected": 4,
}


def can_transition_status(current_status: str, next_status: str) -> bool:
    """Prevent backwards status regressions (e.g., Offered -> Applied)."""
    if current_status == next_status:
        return True
    if current_status == "Offered":
        return False
    if current_status == "Rejected":
        return False
    if next_status == "Rejected":
        return True
    return STATUS_RANK.get(next_status, 0) >= STATUS_RANK.get(current_status, 0)


def _role_similarity(a: str, b: str) -> int:
    tokens_a = {t for t in a.lower().split() if len(t) > 1}
    tokens_b = {t for t in b.lower().split() if len(t) > 1}
    return len(tokens_a & tokens_b)


async def find_matching_application(
    db: AsyncSession,
    user_id: UUID,
    company: str,
    role: str,
) -> Application | None:
    res = await db.execute(
        select(Application).where(
            Application.user_id == user_id,
            Application.company.ilike(company.strip()),
        )
    )
    candidates = list(res.scalars().all())
    if not candidates:
        return None
    if len(candidates) == 1:
        return candidates[0]

    # Pick best role match among multiple applications at the same company
    best = max(candidates, key=lambda app: _role_similarity(app.role, role))
    return best


async def list_email_detections(
    db: AsyncSession, user: User, decision: str | None = None
) -> list[EmailDetectionOut]:
    stmt = select(EmailDetection).where(EmailDetection.user_id == user.id)
    if decision:
        stmt = stmt.where(EmailDetection.decision == decision)
    stmt = stmt.order_by(EmailDetection.received_at.desc())

    res = await db.execute(stmt)
    return [EmailDetectionOut.model_validate(item) for item in res.scalars().all()]


async def apply_detection_to_application(
    db: AsyncSession,
    user_id: UUID,
    detection: EmailDetection,
    decision: str,
    allow_downgrade: bool = False,
) -> bool:
    """
    Apply email detection to matched or new application.
    Uses email `received_at` for timeline dates and ensures out-of-order backfill emails
    do not overwrite statuses set by newer emails for the same application.
    Returns True if status changed or app created.
    """
    event_time = detection.received_at or datetime.now(timezone.utc)
    if event_time.tzinfo is None:
        event_time = event_time.replace(tzinfo=timezone.utc)
    app: Application | None = None
    created_new = False

    if detection.application_id:
        res = await db.execute(
            select(Application).where(
                Application.id == detection.application_id,
                Application.user_id == user_id,
            )
        )
        app = res.scalar_one_or_none()

    if not app:
        app = await find_matching_application(
            db, user_id, detection.company, detection.role
        )

    if not app:
        app = Application(
            user_id=user_id,
            company=detection.company,
            role=detection.role,
            location="Remote",
            work_mode="Remote",
            status=detection.detected_status,
            source="gmail",
            applied_date=event_time.date(),
            gmail_account_email=detection.gmail_account_email,
            gmail_message_id=detection.gmail_message_id,
            gmail_thread_id=detection.gmail_thread_id,
            rfc822_message_id=detection.rfc822_message_id,
            gmail_thread_verified=detection.gmail_thread_verified,
            notes=f"Created automatically from Gmail ({detection.subject}).",
            created_at=event_time,
            updated_at=event_time,
        )
        db.add(app)
        await db.flush()
        created_new = True

    detection.application_id = app.id
    previous_status = app.status

    # Latest-email-wins guard: during backfill (newest first), older emails must not overwrite newer email state
    latest_email_ts = (
        await db.execute(
            select(func.max(EmailDetection.received_at)).where(
                EmailDetection.user_id == user_id,
                EmailDetection.application_id == app.id,
                EmailDetection.id != detection.id,
                EmailDetection.decision.in_(("confirmed", "edited")),
            )
        )
    ).scalar_one_or_none()
    if latest_email_ts is not None and latest_email_ts.tzinfo is None:
        latest_email_ts = latest_email_ts.replace(tzinfo=timezone.utc)

    is_newer_or_latest = latest_email_ts is None or event_time >= latest_email_ts

    if (is_newer_or_latest or not app.rfc822_message_id) and (
        detection.rfc822_message_id or detection.gmail_thread_id
    ):
        app.gmail_message_id = detection.gmail_message_id
        app.gmail_thread_id = detection.gmail_thread_id
        if detection.rfc822_message_id:
            app.rfc822_message_id = detection.rfc822_message_id
        if detection.gmail_thread_verified:
            app.gmail_thread_verified = True

    should_update_status = created_new or (
        is_newer_or_latest
        and (allow_downgrade or can_transition_status(previous_status, detection.detected_status))
    )

    if should_update_status:
        app.status = detection.detected_status
        existing_updated = (
            app.updated_at.replace(tzinfo=timezone.utc)
            if app.updated_at and app.updated_at.tzinfo is None
            else app.updated_at
        )
        app.updated_at = max(existing_updated, event_time) if existing_updated else event_time
        timeline_title = (
            f"Application created from Gmail ({detection.detected_status})"
            if created_new
            else f"AI update {decision}: {detection.detected_status}"
        )
    else:
        timeline_title = (
            f"Historical email logged ({detection.detected_status}; kept {previous_status})"
        )

    db.add(
        ApplicationTimelineEvent(
            application_id=app.id,
            user_id=user_id,
            title=timeline_title,
            description=detection.ai_summary,
            status=detection.detected_status if not created_new else app.status,
            source="ai_email",
            occurred_at=event_time,
        )
    )

    if (
        should_update_status
        and detection.detected_status == "Interview Scheduled"
        and detection.extracted_interview_at
    ):
        existing_iv = await db.execute(
            select(Interview).where(
                Interview.application_id == app.id,
                Interview.user_id == user_id,
                Interview.scheduled_at == detection.extracted_interview_at,
            )
        )
        if not existing_iv.scalar_one_or_none():
            db.add(
                Interview(
                    application_id=app.id,
                    user_id=user_id,
                    company=app.company,
                    role=app.role,
                    round="AI-Detected Interview",
                    scheduled_at=detection.extracted_interview_at,
                    duration_minutes=45,
                    format="Video Call",
                    location_or_platform="Video Link in Email",
                    notes=detection.ai_summary,
                    gmail_message_id=detection.gmail_message_id,
                    gmail_thread_id=detection.gmail_thread_id,
                    rfc822_message_id=detection.rfc822_message_id,
                    gmail_thread_verified=detection.gmail_thread_verified,
                    status="upcoming",
                )
            )

    if should_update_status:
        db.add(
            ActivityLog(
                user_id=user_id,
                application_id=app.id,
                title=f"{app.company} updated to {app.status}",
                description=f"Email detection {decision} ({round(detection.confidence_score * 100)}% confidence).",
                type="email_detected",
                timestamp=event_time,
            )
        )

    return created_new or (should_update_status and previous_status != app.status)


async def confirm_detection(
    db: AsyncSession, user: User, detection_id: UUID
) -> EmailDetectionOut:
    res = await db.execute(
        select(EmailDetection).where(
            EmailDetection.id == detection_id,
            EmailDetection.user_id == user.id,
        )
    )
    item = res.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Detection not found")

    item.decision = "confirmed"
    item.reviewed_at = datetime.now(timezone.utc)
    status_changed = await apply_detection_to_application(
        db, user.id, item, "confirmed", allow_downgrade=True
    )
    if status_changed and item.application_id:
        await create_notification(
            db=db,
            user_id=user.id,
            title=f"{item.company}: updated to {item.detected_status}",
            message=f"Confirmed AI detection: {item.ai_summary}",
            category="ai_update",
            link_to=f"/applications/{item.application_id}",
            gmail_message_id=item.gmail_message_id,
            gmail_thread_id=item.gmail_thread_id,
            rfc822_message_id=item.rfc822_message_id,
            gmail_thread_verified=item.gmail_thread_verified,
            commit=False,
        )
    await db.commit()
    await db.refresh(item)
    return EmailDetectionOut.model_validate(item)


async def edit_detection(
    db: AsyncSession,
    user: User,
    detection_id: UUID,
    payload: EmailDetectionEditRequest,
) -> EmailDetectionOut:
    res = await db.execute(
        select(EmailDetection).where(
            EmailDetection.id == detection_id,
            EmailDetection.user_id == user.id,
        )
    )
    item = res.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Detection not found")

    item.company = payload.company.strip()
    item.role = payload.role.strip()
    item.detected_status = payload.detected_status
    item.extracted_interview_at = payload.extracted_interview_at
    item.ai_summary = payload.ai_summary.strip()
    item.decision = "edited"
    item.reviewed_at = datetime.now(timezone.utc)

    await apply_detection_to_application(db, user.id, item, "edited", allow_downgrade=True)
    if item.application_id:
        await create_notification(
            db=db,
            user_id=user.id,
            title=f"{item.company}: updated to {item.detected_status}",
            message=f"Updated after Email Review: {item.ai_summary}",
            category="ai_update",
            link_to=f"/applications/{item.application_id}",
            gmail_message_id=item.gmail_message_id,
            gmail_thread_id=item.gmail_thread_id,
            rfc822_message_id=item.rfc822_message_id,
            gmail_thread_verified=item.gmail_thread_verified,
            commit=False,
        )
    await db.commit()
    await db.refresh(item)
    return EmailDetectionOut.model_validate(item)


async def reject_detection(
    db: AsyncSession, user: User, detection_id: UUID
) -> EmailDetectionOut:
    res = await db.execute(
        select(EmailDetection).where(
            EmailDetection.id == detection_id,
            EmailDetection.user_id == user.id,
        )
    )
    item = res.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Detection not found")

    item.decision = "rejected"
    item.reviewed_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(item)
    return EmailDetectionOut.model_validate(item)
