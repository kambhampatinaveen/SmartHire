import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.database import AsyncSessionLocal
from app.models.agent_run import AgentRun
from app.models.interview import Interview
from app.services.notification_service import create_notification

logger = logging.getLogger(__name__)


async def send_due_interview_reminders() -> dict:
    """Reminder Agent: notify users 24 hours and 1 hour before scheduled interviews."""
    now = datetime.now(timezone.utc)
    in_24h = now + timedelta(hours=24)
    in_1h = now + timedelta(hours=1)
    sent_24h = 0
    sent_1h = 0

    async with AsyncSessionLocal() as db:
        run = AgentRun(
            agent_name="reminder_agent",
            user_id=None,
            status="running",
            started_at=now,
            emails_processed=0,
            detections_created=0,
        )
        db.add(run)
        await db.flush()

        try:
            res = await db.execute(
                select(Interview).where(
                    Interview.status == "upcoming",
                    Interview.scheduled_at >= now,
                    Interview.scheduled_at <= in_24h,
                )
            )
            interviews = res.scalars().all()

            for iv in interviews:
                sched = (
                    iv.scheduled_at.replace(tzinfo=timezone.utc)
                    if iv.scheduled_at.tzinfo is None
                    else iv.scheduled_at
                )
                calendar_link = f"/interviews?calendar={iv.id}"
                if sched <= in_1h and not iv.reminder_1h_sent:
                    await create_notification(
                        db=db,
                        user_id=iv.user_id,
                        title=f"Interview in 1 hour: {iv.company}",
                        message=(
                            f"{iv.round} for {iv.role} starts soon ({iv.location_or_platform}). "
                            "Add to Google Calendar from Interviews if you haven't yet."
                        ),
                        category="reminder",
                        link_to=calendar_link,
                        gmail_message_id=iv.gmail_message_id,
                        gmail_thread_id=iv.gmail_thread_id,
                        rfc822_message_id=iv.rfc822_message_id,
                        gmail_thread_verified=iv.gmail_thread_verified,
                        commit=False,
                    )
                    iv.reminder_1h_sent = True
                    sent_1h += 1
                elif not iv.reminder_24h_sent:
                    await create_notification(
                        db=db,
                        user_id=iv.user_id,
                        title=f"Upcoming interview tomorrow: {iv.company}",
                        message=(
                            f"{iv.round} for {iv.role} is scheduled within 24 hours. "
                            "Add it to your Google Calendar."
                        ),
                        category="reminder",
                        link_to=calendar_link,
                        gmail_message_id=iv.gmail_message_id,
                        gmail_thread_id=iv.gmail_thread_id,
                        rfc822_message_id=iv.rfc822_message_id,
                        gmail_thread_verified=iv.gmail_thread_verified,
                        commit=False,
                    )
                    iv.reminder_24h_sent = True
                    sent_24h += 1

            run.status = "completed"
            run.finished_at = datetime.now(timezone.utc)
            run.emails_processed = len(interviews)
            run.detections_created = sent_24h + sent_1h
            await db.commit()
        except Exception as exc:
            await db.rollback()
            logger.warning("Reminder agent failed: %s", type(exc).__name__)
            db.add(
                AgentRun(
                    agent_name="reminder_agent",
                    user_id=None,
                    status="failed",
                    started_at=now,
                    finished_at=datetime.now(timezone.utc),
                    emails_processed=0,
                    detections_created=sent_24h + sent_1h,
                    error_summary=type(exc).__name__,
                )
            )
            await db.commit()
            raise

    return {"sent_24h": sent_24h, "sent_1h": sent_1h}
