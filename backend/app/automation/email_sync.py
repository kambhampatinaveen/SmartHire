import logging
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.automation.classifier_agent import classify_email
from app.automation.fetch_agent import fetch_unprocessed_emails
from app.automation.job_opening_agent import process_job_opening_email
from app.automation.local_filter import local_prefilter_email
from app.automation.matcher_agent import match_and_update_from_email
from app.automation.notification_agent import notify_email_detection
from app.database import AsyncSessionLocal
from app.models.agent_run import AgentRun
from app.models.email import ProcessedEmail
from app.models.gmail_connection import GmailConnection
from app.schemas.email_review import GroqClassificationResult
from app.services.gmail_service import GmailReconnectRequiredError, sync_conn_to_state
from app.services.groq_classifier import GroqBudgetExceededError, GroqRateLimitPausedError
from app.services.locks import user_sync_lock
from app.services.notification_service import create_notification

logger = logging.getLogger(__name__)


def _sanitize_error(exc: Exception) -> str:
    """Return a concise, secret-free error summary without tokens or email bodies."""
    return f"{type(exc).__name__}"[:250]


async def process_classified_message(
    db: AsyncSession,
    user_id: UUID,
    msg: dict,
    *,
    fallback_heuristic_only: bool = False,
    precomputed_classification: GroqClassificationResult | None = None,
    groq_calls_used: int | None = None,
    priority: str = "live",
) -> dict:
    """
    Shared per-message pipeline used by both incremental Fetch Agent and Backfill Agent.
    Returns summary flags dict.
    """
    if precomputed_classification is not None:
        classification = precomputed_classification
        groq_calls = 0 if groq_calls_used is None else groq_calls_used
    else:
        skip_local, skip_reason = local_prefilter_email(
            msg.get("sender_email", ""),
            msg.get("subject", ""),
            msg.get("body_text", msg.get("snippet", "")),
            msg.get("headers"),
        )
        if skip_local:
            classification = GroqClassificationResult(
                is_job_related=False,
                result_type="application_update",
                status="other",
                confidence=0.99,
                reason=skip_reason,
            )
            groq_calls = 0
        else:
            received_at = msg.get("received_at")
            received_iso = received_at.isoformat() if received_at else ""
            try:
                classification = await classify_email(
                    sender_email=msg.get("sender_email", ""),
                    subject=msg.get("subject", ""),
                    body_text=msg.get("body_text", msg.get("snippet", "")),
                    received_at_iso=received_iso,
                    user_id=user_id,
                    candidate_urls=msg.get("candidate_urls"),
                    priority=priority,
                )
            except TypeError:
                # Backwards compatibility with test mocks that do not accept `priority` kwarg
                classification = await classify_email(
                    sender_email=msg.get("sender_email", ""),
                    subject=msg.get("subject", ""),
                    body_text=msg.get("body_text", msg.get("snippet", "")),
                    received_at_iso=received_iso,
                    user_id=user_id,
                    candidate_urls=msg.get("candidate_urls"),
                )
            groq_calls = 0 if fallback_heuristic_only else 1

    if classification.is_job_related and classification.result_type == "job_opening":
        created_jobs = await process_job_opening_email(
            db=db, user_id=user_id, msg=msg, classification=classification
        )
        if created_jobs > 0:
            await create_notification(
                db=db,
                user_id=user_id,
                title=f"New job opening{'s' if created_jobs > 1 else ''} detected",
                message=f"Added {created_jobs} matching role{'s' if created_jobs > 1 else ''} to Job Openings.",
                category="ai_update",
                link_to="/job-openings",
                gmail_message_id=msg.get("id"),
                gmail_thread_id=msg.get("thread_id"),
                rfc822_message_id=msg.get("rfc822_message_id"),
                gmail_thread_verified=bool(msg.get("thread_verified", False)),
                commit=False,
            )
        return {
            "is_job": True,
            "created_item": created_jobs > 0,
            "groq_calls": groq_calls,
            "auto_applied": False,
            "pending_review": False,
            "job_openings_created": created_jobs,
        }

    detection, auto_applied, status_changed = await match_and_update_from_email(
        db=db,
        user_id=user_id,
        msg=msg,
        classification=classification,
    )
    if detection is None:
        return {
            "is_job": False,
            "created_item": False,
            "groq_calls": groq_calls,
            "auto_applied": False,
            "pending_review": False,
            "job_openings_created": 0,
        }

    await notify_email_detection(
        db=db,
        user_id=user_id,
        detection=detection,
        auto_applied=auto_applied,
        status_changed=status_changed,
    )
    return {
        "is_job": True,
        "created_item": True,
        "groq_calls": groq_calls,
        "auto_applied": auto_applied,
        "pending_review": not auto_applied,
        "job_openings_created": 0,
    }


async def sync_user_gmail(
    db: AsyncSession, conn: GmailConnection, max_results: int = 20
) -> dict:
    """
    Run the Phase 4 incremental agent pipeline for a single connected Gmail user
    under an exclusive per-user lock.
    """
    async with user_sync_lock(conn.user_id, ttl_seconds=300) as acquired:
        if not acquired:
            return {
                "processed": 0,
                "detectionsCreated": 0,
                "jobOpeningsCreated": 0,
                "skippedDuplicates": 0,
                "failedEmails": 0,
                "locked": True,
                "lastSyncedAt": conn.last_synced_at.isoformat() if conn.last_synced_at else None,
            }

        if conn.connection_status == "needs_reconnect":
            raise GmailReconnectRequiredError("Gmail connection needs reconnect.")

        conn_user_id = conn.user_id
        started_at = datetime.now(timezone.utc)
        run = AgentRun(
            agent_name="gmail_sync_pipeline",
            user_id=conn_user_id,
            status="running",
            started_at=started_at,
            emails_processed=0,
            detections_created=0,
            groq_calls=0,
            tokens_used=0,
        )
        db.add(run)
        await db.commit()
        run_id = run.id
        conn_id = conn.id

        processed_count = 0
        detections_created = 0
        auto_applied_count = 0
        pending_review_count = 0
        job_openings_created = 0
        groq_calls = 0
        skipped_non_job = 0
        skipped_duplicates = 0
        failed_emails = 0
        last_error: str | None = None

        try:
            existing_email_count = (
                await db.execute(
                    select(func.count(ProcessedEmail.id)).where(
                        ProcessedEmail.user_id == conn.user_id
                    )
                )
            ).scalar_one() or 0
            force_fallback = conn.backfill_status in ("not_started", "idle") and existing_email_count == 0
            fresh_messages, skipped_duplicates, new_history_id = await fetch_unprocessed_emails(
                db,
                conn,
                max_results=max_results,
                force_query_fallback=force_fallback,
            )
            await db.commit()

            for msg in fresh_messages:
                msg.setdefault("gmail_account_email", conn.gmail_email.strip().lower())
                try:
                    msg_res = await process_classified_message(
                        db, conn.user_id, msg, priority="live"
                    )
                    groq_calls += msg_res["groq_calls"]
                    processed_count += 1
                    if not msg_res["is_job"]:
                        skipped_non_job += 1
                    else:
                        if msg_res["job_openings_created"] > 0:
                            job_openings_created += msg_res["job_openings_created"]
                        elif msg_res["created_item"]:
                            detections_created += 1
                        if msg_res["auto_applied"]:
                            auto_applied_count += 1
                        if msg_res["pending_review"]:
                            pending_review_count += 1
                    await db.commit()
                except (GroqBudgetExceededError, GroqRateLimitPausedError) as budget_exc:
                    await db.rollback()
                    last_error = _sanitize_error(budget_exc)
                    failed_emails += 1
                    break
                except Exception as email_exc:
                    await db.rollback()
                    failed_emails += 1
                    last_error = _sanitize_error(email_exc)
                    logger.warning(
                        "Gmail message processing failed user=%s error=%s; continuing batch",
                        conn.user_id,
                        last_error,
                    )

            now = datetime.now(timezone.utc)
            conn_row = (
                await db.execute(select(GmailConnection).where(GmailConnection.id == conn_id))
            ).scalar_one_or_none()
            run_row = (
                await db.execute(select(AgentRun).where(AgentRun.id == run_id))
            ).scalar_one_or_none()

            if conn_row is not None:
                conn_row.last_synced_at = now
                conn_row.last_error_code = last_error[:64] if last_error else None
                if new_history_id and failed_emails == 0:
                    conn_row.history_id = new_history_id
                await sync_conn_to_state(db, conn_row)

            if run_row is not None:
                run_row.status = "completed" if failed_emails == 0 else "completed_with_errors"
                run_row.finished_at = now
                run_row.emails_processed = processed_count
                run_row.detections_created = detections_created
                run_row.groq_calls = groq_calls
                run_row.error_summary = last_error

            await db.commit()
            if conn_row is not None:
                conn.last_synced_at = conn_row.last_synced_at
                conn.history_id = conn_row.history_id

            return {
                "processed": processed_count,
                "detectionsCreated": detections_created,
                "autoApplied": auto_applied_count,
                "pendingReview": pending_review_count,
                "jobOpeningsCreated": job_openings_created,
                "skippedNonJob": skipped_non_job,
                "skippedDuplicates": skipped_duplicates,
                "failedEmails": failed_emails,
                "lastSyncedAt": now.isoformat(),
            }
        except Exception as exc:
            await db.rollback()
            err = _sanitize_error(exc)
            logger.warning("Gmail sync failed for user=%s error=%s", conn_user_id, err)
            conn_row = (
                await db.execute(select(GmailConnection).where(GmailConnection.id == conn_id))
            ).scalar_one_or_none()
            if conn_row is not None:
                conn_row.last_error_code = err[:64]
            run_row = (
                await db.execute(select(AgentRun).where(AgentRun.id == run_id))
            ).scalar_one_or_none()
            if run_row is not None:
                run_row.status = "failed"
                run_row.finished_at = datetime.now(timezone.utc)
                run_row.emails_processed = processed_count
                run_row.detections_created = detections_created
                run_row.groq_calls = groq_calls
                run_row.error_summary = err
                await db.commit()
            raise


async def sync_user_gmail_by_id(
    db: AsyncSession, user_id: UUID, max_results: int = 20
) -> dict:
    """Look up a user's connected Gmail account and run the incremental sync pipeline."""
    res = await db.execute(
        select(GmailConnection).where(GmailConnection.user_id == user_id)
    )
    conn = res.scalar_one_or_none()
    if not conn:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Gmail is not connected for this account.",
        )
    if conn.connection_status == "needs_reconnect":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Gmail authorization expired or was revoked. Please reconnect Gmail in Settings.",
        )
    try:
        return await sync_user_gmail(db, conn, max_results=max_results)
    except GmailReconnectRequiredError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


async def sync_user_gmail_isolated(user_id: UUID) -> dict:
    """Dedicated session runner for per-user Celery incremental sync tasks."""
    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(GmailConnection).where(GmailConnection.user_id == user_id)
        )
        conn = res.scalar_one_or_none()
        if not conn or conn.connection_status != "connected" or not conn.auto_scan_enabled:
            return {"skipped": True, "user_id": str(user_id)}
        return await sync_user_gmail(db, conn)


async def sync_all_users_gmail() -> dict:
    """Fallback sequential coordinator if called directly outside Celery fan-out."""
    total_users = 0
    total_processed = 0
    total_detections = 0
    failures = 0

    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(GmailConnection.user_id).where(
                GmailConnection.connection_status == "connected",
                GmailConnection.auto_scan_enabled.is_(True),
            )
        )
        user_ids = list(res.scalars().all())
        total_users = len(user_ids)

    for uid in user_ids:
        try:
            summary = await sync_user_gmail_isolated(uid)
            total_processed += summary.get("processed", 0)
            total_detections += summary.get("detectionsCreated", 0)
        except Exception:
            failures += 1

    return {
        "users": total_users,
        "processed": total_processed,
        "detectionsCreated": total_detections,
        "failures": failures,
    }
