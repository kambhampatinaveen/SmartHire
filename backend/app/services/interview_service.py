from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.activity import ActivityLog
from app.models.application import Application, ApplicationTimelineEvent
from app.models.interview import Interview
from app.models.user import User
from app.schemas.dashboard import InterviewOut
from app.schemas.interview import InterviewCreate, InterviewListOut, InterviewUpdate


async def list_interviews(db: AsyncSession, user: User) -> InterviewListOut:
    up_rows = await db.execute(
        select(Interview)
        .where(Interview.user_id == user.id, Interview.status == "upcoming")
        .order_by(Interview.scheduled_at.asc())
    )
    past_rows = await db.execute(
        select(Interview)
        .where(Interview.user_id == user.id, Interview.status != "upcoming")
        .order_by(Interview.scheduled_at.desc())
    )
    return InterviewListOut(
        upcoming=[InterviewOut.model_validate(iv) for iv in up_rows.scalars().all()],
        past=[InterviewOut.model_validate(iv) for iv in past_rows.scalars().all()],
    )


async def create_interview(
    db: AsyncSession, user: User, payload: InterviewCreate
) -> InterviewOut:
    app_res = await db.execute(
        select(Application).where(
            Application.id == payload.application_id,
            Application.user_id == user.id,
        )
    )
    app = app_res.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found")

    now = datetime.now(timezone.utc)
    interview = Interview(
        application_id=app.id,
        user_id=user.id,
        company=app.company,
        role=app.role,
        round=payload.round.strip(),
        scheduled_at=payload.scheduled_at,
        duration_minutes=payload.duration_minutes,
        format=payload.format,
        meeting_link=payload.meeting_link.strip() if payload.meeting_link else None,
        interviewer=payload.interviewer.strip() if payload.interviewer else None,
        location_or_platform=payload.location_or_platform.strip(),
        notes=payload.notes.strip() if payload.notes else None,
        gmail_message_id=app.gmail_message_id,
        gmail_thread_id=app.gmail_thread_id,
        rfc822_message_id=app.rfc822_message_id,
        gmail_thread_verified=app.gmail_thread_verified,
        status="upcoming",
    )
    db.add(interview)

    if app.status != "Interview Scheduled":
        app.status = "Interview Scheduled"
        app.updated_at = now
        db.add(
            ApplicationTimelineEvent(
                application_id=app.id,
                user_id=user.id,
                title=f"Interview scheduled: {interview.round}",
                description=f"Scheduled for {interview.scheduled_at.isoformat()}.",
                status="Interview Scheduled",
                source="manual",
                occurred_at=now,
            )
        )

    db.add(
        ActivityLog(
            user_id=user.id,
            application_id=app.id,
            title=f"Interview scheduled with {app.company}",
            description=f"{interview.round} ({interview.format}).",
            type="interview",
            timestamp=now,
        )
    )

    await db.commit()
    await db.refresh(interview)
    return InterviewOut.model_validate(interview)


async def update_interview(
    db: AsyncSession, user: User, interview_id: UUID, payload: InterviewUpdate
) -> InterviewOut:
    res = await db.execute(
        select(Interview).where(Interview.id == interview_id, Interview.user_id == user.id)
    )
    interview = res.scalar_one_or_none()
    if not interview:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview not found")

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(interview, field, value)
    interview.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(interview)
    return InterviewOut.model_validate(interview)


def build_google_calendar_url(interview: Interview) -> str:
    start = (
        interview.scheduled_at.astimezone(timezone.utc)
        if interview.scheduled_at.tzinfo
        else interview.scheduled_at.replace(tzinfo=timezone.utc)
    )
    end = start + timedelta(minutes=interview.duration_minutes)
    fmt = "%Y%m%dT%H%M%SZ"
    details = "\n".join(
        line
        for line in [
            f"Role: {interview.role}",
            f"Format: {interview.format}",
            f"Interviewer: {interview.interviewer}" if interview.interviewer else "",
            f"Meeting Link: {interview.meeting_link}" if interview.meeting_link else "",
            f"Notes: {interview.notes}" if interview.notes else "",
        ]
        if line
    )
    params = urlencode(
        {
            "action": "TEMPLATE",
            "text": f"{interview.company} — {interview.round} ({interview.role})",
            "dates": f"{start.strftime(fmt)}/{end.strftime(fmt)}",
            "details": details,
            "location": interview.meeting_link or interview.location_or_platform,
        }
    )
    return f"https://calendar.google.com/calendar/render?{params}"


async def get_interview_calendar_url(db: AsyncSession, user: User, interview_id: UUID) -> dict:
    res = await db.execute(
        select(Interview).where(Interview.id == interview_id, Interview.user_id == user.id)
    )
    interview = res.scalar_one_or_none()
    if not interview:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview not found")
    return {"calendarUrl": build_google_calendar_url(interview)}
