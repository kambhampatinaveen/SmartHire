from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.activity import ActivityLog
from app.models.application import Application, ApplicationTimelineEvent
from app.models.email import EmailDetection
from app.models.user import User
from app.services.notification_service import create_notification
from app.schemas.application import (
    ApplicationCreate,
    ApplicationOut,
    ApplicationUpdate,
    RelatedEmailOut,
    TimelineEventOut,
)


def _to_application_out(app: Application) -> ApplicationOut:
    timeline = [
        TimelineEventOut.model_validate(ev)
        for ev in sorted(app.timeline_events, key=lambda e: e.occurred_at, reverse=True)
    ]
    sorted_confirmed = sorted(
        [e for e in app.email_detections if e.decision in ("confirmed", "edited")],
        key=lambda e: e.received_at,
        reverse=True,
    )
    related_emails = [
        RelatedEmailOut(
            id=ed.id,
            application_id=app.id,
            from_address=ed.sender_email,
            subject=ed.subject,
            snippet=ed.snippet,
            received_at=ed.received_at,
            detected_status=ed.detected_status,  # type: ignore[arg-type]
            confidence_score=ed.confidence_score,
            gmail_message_id=ed.gmail_message_id,
            gmail_thread_id=ed.gmail_thread_id,
            rfc822_message_id=ed.rfc822_message_id,
            gmail_thread_verified=ed.gmail_thread_verified,
        )
        for ed in sorted_confirmed
    ]
    latest_msg_id = app.gmail_message_id or (sorted_confirmed[0].gmail_message_id if sorted_confirmed else None)
    latest_thread_id = app.gmail_thread_id or (sorted_confirmed[0].gmail_thread_id if sorted_confirmed else None)
    latest_rfc822_id = app.rfc822_message_id or (sorted_confirmed[0].rfc822_message_id if sorted_confirmed else None)
    latest_verified = app.gmail_thread_verified or (sorted_confirmed[0].gmail_thread_verified if sorted_confirmed else False)
    return ApplicationOut(
        id=app.id,
        company=app.company,
        role=app.role,
        location=app.location,
        work_mode=app.work_mode,
        status=app.status,  # type: ignore[arg-type]
        source=app.source,
        applied_date=app.applied_date,
        updated_at=app.updated_at,
        salary_range=app.salary_range,
        job_url=app.job_url,
        recruiter_name=app.recruiter_name,
        recruiter_email=app.recruiter_email,
        gmail_message_id=latest_msg_id,
        gmail_thread_id=latest_thread_id,
        rfc822_message_id=latest_rfc822_id,
        gmail_thread_verified=latest_verified,
        notes=app.notes,
        timeline=timeline,
        related_emails=related_emails,
    )


async def list_applications(
    db: AsyncSession,
    user: User,
    search: str | None = None,
    status_filter: str | None = None,
    sort_by: str = "updatedAt",
    sort_dir: str = "desc",
) -> list[ApplicationOut]:
    stmt = (
        select(Application)
        .where(Application.user_id == user.id)
        .options(
            selectinload(Application.timeline_events),
            selectinload(Application.email_detections),
        )
    )

    if status_filter and status_filter != "All":
        stmt = stmt.where(Application.status == status_filter)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Application.company.ilike(pattern),
                Application.role.ilike(pattern),
                Application.location.ilike(pattern),
            )
        )

    sort_map = {
        "appliedDate": Application.applied_date,
        "updatedAt": Application.updated_at,
        "company": Application.company,
        "status": Application.status,
    }
    column = sort_map.get(sort_by, Application.updated_at)
    order_fn = asc if sort_dir == "asc" else desc
    stmt = stmt.order_by(order_fn(column))

    result = await db.execute(stmt)
    apps = result.scalars().all()
    return [_to_application_out(app) for app in apps]


async def _get_owned_application(
    db: AsyncSession, user: User, application_id: UUID
) -> Application:
    stmt = (
        select(Application)
        .where(Application.id == application_id, Application.user_id == user.id)
        .options(
            selectinload(Application.timeline_events),
            selectinload(Application.email_detections),
        )
        .execution_options(populate_existing=True)
    )
    result = await db.execute(stmt)
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found")
    return app


async def get_application(db: AsyncSession, user: User, application_id: UUID) -> ApplicationOut:
    app = await _get_owned_application(db, user, application_id)
    return _to_application_out(app)


async def create_application(
    db: AsyncSession, user: User, payload: ApplicationCreate
) -> ApplicationOut:
    now = datetime.now(timezone.utc)
    app = Application(
        user_id=user.id,
        company=payload.company.strip(),
        role=payload.role.strip(),
        location=payload.location.strip(),
        work_mode=payload.work_mode,
        status=payload.status,
        applied_date=payload.applied_date,
        salary_range=payload.salary_range.strip() if payload.salary_range else None,
        job_url=payload.job_url.strip() if payload.job_url else None,
        recruiter_name=payload.recruiter_name.strip() if payload.recruiter_name else None,
        recruiter_email=payload.recruiter_email.strip() if payload.recruiter_email else None,
        notes=payload.notes.strip(),
    )
    db.add(app)
    await db.flush()

    db.add(
        ApplicationTimelineEvent(
            application_id=app.id,
            user_id=user.id,
            title=f"Application logged ({app.status})",
            description=f"Added {app.role} at {app.company}.",
            status=app.status,
            source="manual",
            occurred_at=now,
        )
    )
    db.add(
        ActivityLog(
            user_id=user.id,
            application_id=app.id,
            title=f"Added application for {app.company}",
            description=f"{app.role} ({app.work_mode}) added as {app.status}.",
            type="application_added",
            timestamp=now,
        )
    )
    await db.commit()
    return await get_application(db, user, app.id)


async def update_application(
    db: AsyncSession, user: User, application_id: UUID, payload: ApplicationUpdate
) -> ApplicationOut:
    app = await _get_owned_application(db, user, application_id)
    now = datetime.now(timezone.utc)
    previous_status = app.status

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if isinstance(value, str) and field != "notes":
            value = value.strip() or None if field in {"salary_range", "job_url", "recruiter_name", "recruiter_email"} else value.strip()
        setattr(app, field, value)
    app.updated_at = now

    if "status" in data and data["status"] and data["status"] != previous_status:
        new_status = data["status"]
        db.add(
            ApplicationTimelineEvent(
                application_id=app.id,
                user_id=user.id,
                title=f"Status updated to {new_status}",
                description=f"Changed manually from {previous_status} to {new_status}.",
                status=new_status,
                source="manual",
                occurred_at=now,
            )
        )
        db.add(
            ActivityLog(
                user_id=user.id,
                application_id=app.id,
                title=f"{app.company} moved to {new_status}",
                description=f"{app.role} status updated manually.",
                type="status_change",
                timestamp=now,
            )
        )
        await create_notification(
            db=db,
            user_id=user.id,
            title=f"{app.company}: moved to {new_status}",
            message=f"{app.role} status changed from {previous_status} to {new_status}.",
            category="system",
            link_to=f"/applications/{app.id}",
            commit=False,
        )

    await db.commit()
    return await get_application(db, user, app.id)


async def delete_application(db: AsyncSession, user: User, application_id: UUID) -> None:
    app = await _get_owned_application(db, user, application_id)
    await db.delete(app)
    await db.commit()
