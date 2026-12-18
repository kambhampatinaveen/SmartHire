import asyncio
from datetime import datetime, timezone
import logging
from uuid import UUID

from sqlalchemy import select

from app.automation.backfill_agent import run_backfill_for_user
from app.automation.email_sync import sync_user_gmail_isolated
from app.automation.reminders import send_due_interview_reminders
from app.celery_app import celery_app
from app.database import AsyncSessionLocal, engine
from app.models.gmail_connection import GmailConnection
from app.services.gmail_service import expire_stale_backfill_if_needed

logger = logging.getLogger(__name__)


def _run_async(coro_factory):
    """Run an async coroutine cleanly inside a Celery worker and dispose asyncpg pool before loop exit."""

    async def _runner():
        try:
            return await coro_factory()
        finally:
            await engine.dispose()

    return asyncio.run(_runner())


async def _fetch_active_connections() -> list[tuple[UUID, str, str | None, datetime | None]]:
    async with AsyncSessionLocal() as db:
        conns = (
            await db.execute(
                select(GmailConnection).where(
                    GmailConnection.connection_status == "connected",
                    GmailConnection.auto_scan_enabled.is_(True),
                    GmailConnection.privacy_consented_at.is_not(None),
                )
            )
        ).scalars().all()
        for conn in conns:
            await expire_stale_backfill_if_needed(db, conn)
        return [
            (c.user_id, c.backfill_status, c.last_error_code, c.rate_limit_reset_at)
            for c in conns
        ]


@celery_app.task(name="app.automation.tasks.sync_user_gmail_task")
def sync_user_gmail_task(user_id_str: str) -> dict:
    uid = UUID(user_id_str)
    return _run_async(lambda: sync_user_gmail_isolated(uid))


@celery_app.task(name="app.automation.tasks.run_user_backfill_task")
def run_user_backfill_task(user_id_str: str, reset: bool = False) -> dict:
    uid = UUID(user_id_str)
    return _run_async(lambda: run_backfill_for_user(uid, reset=reset))


def _dispatch_connections(connections: list) -> dict:
    dispatched_sync = 0
    dispatched_backfill = 0
    failures = 0
    now = datetime.now(timezone.utc)

    live_users: list[UUID] = []
    backfill_users: list[UUID] = []

    for item in connections:
        if len(item) == 3:
            uid, backfill_status, last_error_code = item
            reset_at = None
        else:
            uid, backfill_status, last_error_code, reset_at = item
        if backfill_status == "completed":
            live_users.append(uid)
            continue

        if backfill_status == "paused_rate_limit":
            if reset_at is not None:
                rt = (
                    reset_at.astimezone(timezone.utc)
                    if reset_at.tzinfo
                    else reset_at.replace(tzinfo=timezone.utc)
                )
                if rt > now:
                    continue
            backfill_users.append(uid)
            continue

        resumable_failure = backfill_status == "failed" and last_error_code in (
            "GroqRateLimit429",
            "stale_worker_timeout",
            "batch_limit_resume_needed",
        )
        if backfill_status in ("not_started", "idle") or resumable_failure:
            backfill_users.append(uid)

    # Dispatch live 5-minute syncs first (priority queue behavior)
    for uid in live_users:
        try:
            sync_user_gmail_task.delay(str(uid))
            dispatched_sync += 1
        except Exception as exc:
            failures += 1
            logger.warning("Failed to enqueue live sync task for user=%s err=%s", uid, type(exc).__name__)

    for uid in backfill_users:
        try:
            run_user_backfill_task.delay(str(uid))
            dispatched_backfill += 1
        except Exception as exc:
            failures += 1
            logger.warning("Failed to enqueue backfill task for user=%s err=%s", uid, type(exc).__name__)

    return {
        "users": len(connections),
        "dispatchedSync": dispatched_sync,
        "dispatchedBackfill": dispatched_backfill,
        "failures": failures,
    }


@celery_app.task(name="app.automation.tasks.sync_all_connected_gmails")
def sync_all_connected_gmails() -> dict:
    """
    Scheduler entry point (runs every 5 minutes via Celery Beat).
    Prioritizes live incremental syncs before old-mail backfill resumes,
    and automatically resumes 'paused_rate_limit' backfills once rate_limit_reset_at passes.
    """
    connections = _run_async(_fetch_active_connections)
    return _dispatch_connections(connections)


@celery_app.task(name="app.automation.tasks.dispatch_interview_reminders")
def dispatch_interview_reminders() -> dict:
    return _run_async(send_due_interview_reminders)
