from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.database import AsyncSessionLocal
from app.models.interview import Interview
from app.services.notification_service import create_notification


async def send_due_interview_reminders() -> dict:
    now = datetime.now(timezone.utc)
    in_24h = now + timedelta(hours=24)
    in_1h = now + timedelta(hours=1)

    sent_24h = 0
    sent_1h = 0

    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(Interview).where(
                Interview.status == "upcoming",
                Interview.scheduled_at > now,
                Interview.scheduled_at <= in_24h,
            )
        )
        interviews = res.scalars().all()

        for iv in interviews:
            scheduled_utc = (
                iv.scheduled_at.astimezone(timezone.utc)
                if iv.scheduled_at.tzinfo
                else iv.scheduled_at.replace(tzinfo=timezone.utc)
            )
            if not iv.reminder_1h_sent and scheduled_utc <= in_1h:
                await create_notification(
                    db=db,
                    user_id=iv.user_id,
                    title=f"Interview in < 1 hour: {iv.company}",
                    message=f"{iv.round} for {iv.role} starts soon ({iv.location_or_platform}).",
                    category="reminder",
                    link_to="/interviews",
                    commit=False,
                )
                iv.reminder_1h_sent = True
                iv.reminder_24h_sent = True
                sent_1h += 1
            elif not iv.reminder_24h_sent:
                await create_notification(
                    db=db,
                    user_id=iv.user_id,
                    title=f"Upcoming interview tomorrow: {iv.company}",
                    message=f"{iv.round} for {iv.role} is scheduled within 24 hours.",
                    category="interview",
                    link_to="/interviews",
                    commit=False,
                )
                iv.reminder_24h_sent = True
                sent_24h += 1

        await db.commit()

    return {"sent24h": sent_24h, "sent1h": sent_1h}
