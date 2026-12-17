from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.activity import ActivityLog
from app.models.application import Application
from app.models.email import EmailDetection
from app.models.interview import Interview
from app.models.user import User
from app.schemas.dashboard import ActivityItemOut, DashboardSummaryOut, InterviewOut

ALL_STATUSES = [
    "Applied",
    "Shortlisted",
    "Interview Scheduled",
    "Offered",
    "Rejected",
]


async def get_dashboard_summary(db: AsyncSession, user: User) -> DashboardSummaryOut:
    counts_by_status = {status: 0 for status in ALL_STATUSES}

    count_rows = await db.execute(
        select(Application.status, func.count(Application.id))
        .where(Application.user_id == user.id)
        .group_by(Application.status)
    )
    total = 0
    for app_status, count in count_rows.all():
        counts_by_status[app_status] = count
        total += count

    iv_rows = await db.execute(
        select(Interview)
        .where(Interview.user_id == user.id, Interview.status == "upcoming")
        .order_by(Interview.scheduled_at.asc())
        .limit(5)
    )
    upcoming_interviews = [InterviewOut.model_validate(iv) for iv in iv_rows.scalars().all()]

    act_rows = await db.execute(
        select(ActivityLog)
        .where(ActivityLog.user_id == user.id)
        .order_by(ActivityLog.timestamp.desc())
        .limit(6)
    )
    recent_activity = [ActivityItemOut.model_validate(act) for act in act_rows.scalars().all()]

    pending_count_row = await db.execute(
        select(func.count(EmailDetection.id)).where(
            EmailDetection.user_id == user.id,
            EmailDetection.decision == "pending",
        )
    )
    pending_email_reviews = pending_count_row.scalar_one() or 0

    return DashboardSummaryOut(
        total_applications=total,
        counts_by_status=counts_by_status,
        upcoming_interviews=upcoming_interviews,
        recent_activity=recent_activity,
        pending_email_reviews=pending_email_reviews,
    )
