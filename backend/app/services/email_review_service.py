from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.activity import ActivityLog
from app.models.application import Application, ApplicationTimelineEvent
from app.models.email import EmailDetection
from app.models.interview import Interview
from app.models.user import User
from app.schemas.email_review import EmailDetectionEditRequest, EmailDetectionOut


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
) -> None:
    now = datetime.now(timezone.utc)
    app: Application | None = None

    if detection.application_id:
        res = await db.execute(
            select(Application).where(
                Application.id == detection.application_id,
                Application.user_id == user_id,
            )
        )
        app = res.scalar_one_or_none()

    if not app:
        res = await db.execute(
            select(Application).where(
                Application.user_id == user_id,
                Application.company.ilike(detection.company),
            )
        )
        app = res.scalar_one_or_none()

    if not app:
        app = Application(
            user_id=user_id,
            company=detection.company,
            role=detection.role,
            location="Remote",
            work_mode="Remote",
            status=detection.detected_status,
            applied_date=now.date(),
            notes=f"Created from AI email review ({detection.subject}).",
        )
        db.add(app)
        await db.flush()

    detection.application_id = app.id
    app.status = detection.detected_status
    app.updated_at = now

    db.add(
        ApplicationTimelineEvent(
            application_id=app.id,
            user_id=user_id,
            title=f"AI update {decision}: {detection.detected_status}",
            description=detection.ai_summary,
            status=detection.detected_status,
            source="ai_email",
            occurred_at=now,
        )
    )

    if detection.detected_status == "Interview Scheduled" and detection.extracted_interview_at:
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
                    status="upcoming",
                )
            )

    db.add(
        ActivityLog(
            user_id=user_id,
            application_id=app.id,
            title=f"{app.company} updated to {detection.detected_status}",
            description=f"Email detection {decision} ({round(detection.confidence_score * 100)}% confidence).",
            type="email_detected",
            timestamp=now,
        )
    )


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
    await apply_detection_to_application(db, user.id, item, "confirmed")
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

    await apply_detection_to_application(db, user.id, item, "edited")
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
