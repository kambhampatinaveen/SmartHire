from datetime import datetime, timezone
import hashlib
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.activity import ActivityLog
from app.models.application import Application, ApplicationTimelineEvent
from app.models.job_opening import JobOpening
from app.models.user import User
from app.schemas.job_opening import JobOpeningOut


def compute_job_opening_dedup_hash(company: str, title: str, apply_url: str) -> str:
    norm = f"{company.strip().lower()}|{title.strip().lower()}|{apply_url.strip().lower()}"
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


async def list_job_openings(
    db: AsyncSession,
    user: User,
    *,
    source: str | None = None,
    status_filter: str | None = None,
    search: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> list[JobOpeningOut]:
    stmt = select(JobOpening).where(JobOpening.user_id == user.id)
    if source and source.lower() != "all":
        stmt = stmt.where(JobOpening.source == source.lower())
    if status_filter and status_filter.lower() != "all":
        stmt = stmt.where(JobOpening.status == status_filter.lower())
    else:
        stmt = stmt.where(JobOpening.status != "dismissed")

    if search and search.strip():
        q = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                JobOpening.title.ilike(q),
                JobOpening.company.ilike(q),
                JobOpening.location.ilike(q),
            )
        )

    stmt = stmt.order_by(JobOpening.created_at.desc()).limit(min(limit, 200)).offset(max(offset, 0))
    rows = (await db.execute(stmt)).scalars().all()
    return [JobOpeningOut.model_validate(item) for item in rows]


async def update_job_opening_status(
    db: AsyncSession,
    user: User,
    opening_id: UUID,
    next_status: str,
) -> JobOpeningOut:
    item = (
        await db.execute(
            select(JobOpening).where(JobOpening.id == opening_id, JobOpening.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job opening not found")

    item.status = next_status
    item.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(item)
    return JobOpeningOut.model_validate(item)


async def mark_job_opening_applied(
    db: AsyncSession,
    user: User,
    opening_id: UUID,
) -> JobOpeningOut:
    item = (
        await db.execute(
            select(JobOpening).where(JobOpening.id == opening_id, JobOpening.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job opening not found")

    now = datetime.now(timezone.utc)
    if item.application_id is None:
        app = Application(
            user_id=user.id,
            company=item.company[:120],
            role=item.title[:160],
            location=(item.location or "Remote")[:120],
            work_mode="Remote" if (item.location or "").lower() == "remote" else "Hybrid",
            status="Applied",
            source=item.source,
            applied_date=now.date(),
            job_url=item.apply_url[:500],
            gmail_message_id=item.gmail_message_id,
            gmail_thread_id=item.gmail_thread_id,
            rfc822_message_id=item.rfc822_message_id,
            gmail_thread_verified=item.gmail_thread_verified,
            notes=f"Added from Job Openings ({item.source}).",
        )
        db.add(app)
        await db.flush()

        db.add(
            ApplicationTimelineEvent(
                application_id=app.id,
                user_id=user.id,
                title="Application added from Job Openings",
                description=f"Marked {item.title} at {item.company} ({item.source}) as Applied.",
                status="Applied",
                source="manual",
                occurred_at=now,
            )
        )
        db.add(
            ActivityLog(
                user_id=user.id,
                application_id=app.id,
                title=f"Applied to {item.company}",
                description=f"{item.title} added from {item.source} job alert.",
                type="application_added",
                timestamp=now,
            )
        )
        item.application_id = app.id

    item.status = "applied"
    item.updated_at = now
    await db.commit()
    await db.refresh(item)
    return JobOpeningOut.model_validate(item)
