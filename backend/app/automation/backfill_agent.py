from datetime import datetime, timedelta, timezone
import logging
import os
from uuid import UUID

import httpx
from sqlalchemy import select

from app.automation import email_sync as email_sync_mod
from app.automation.classifier_agent import classify_email_batch
from app.automation.email_sync import _sanitize_error, process_classified_message
from app.automation.fetch_agent import filter_unprocessed_messages
from app.automation.local_filter import local_prefilter_email
from app.config import get_settings
from app.database import AsyncSessionLocal
from app.models.agent_run import AgentRun
from app.models.gmail_connection import GmailConnection
from app.schemas.email_review import GroqClassificationResult
from app.services.gmail_service import (
    GmailReconnectRequiredError,
    _to_connection_out,
    fetch_gmail_message_page,
    sync_conn_to_state,
)
from app.services.groq_classifier import GroqBudgetExceededError, GroqRateLimitPausedError
from app.services.locks import user_sync_lock
from app.services.notification_service import create_notification
from app.services.rate_limiter import sync_model_headers_from_groq
from app.services.ws_manager import publish_ws_event

logger = logging.getLogger(__name__)

# Local Gmail query pre-filter so marketing newsletters and promotions are never sent to Groq
BACKFILL_GMAIL_QUERY = (
    "-in:spam -in:trash -category:promotions -category:social "
    "(linkedin OR naukri OR unstop OR application OR applied OR interview OR shortlisted "
    "OR offer OR hiring OR opportunity OR career OR talent OR recruiter OR regret OR \"job alert\")"
)


async def _emit_backfill_ws(conn: GmailConnection) -> None:
    payload = _to_connection_out(conn).model_dump(by_alias=True, mode="json")
    await publish_ws_event(
        conn.user_id,
        {
            "type": "backfill_progress",
            "userId": str(conn.user_id),
            "gmail": payload,
        },
    )


def _schedule_backfill_resume(user_id: UUID, reset_at: datetime) -> None:
    """Schedule automatic Celery resume after a rate-limit cooldown when broker is available."""
    if "PYTEST_CURRENT_TEST" in os.environ:
        return
    try:
        from app.automation.tasks import run_user_backfill_task

        now = datetime.now(timezone.utc)
        target = reset_at if reset_at > now else (now + timedelta(seconds=15))
        # Cap ETA wait window at 24h; Beat every 5 min also checks rate_limit_reset_at
        if (target - now).total_seconds() <= 86400:
            run_user_backfill_task.apply_async((str(user_id),), eta=target)
    except Exception:
        logger.debug("Could not schedule ETA resume task for user=%s; Beat will resume.", user_id)


async def run_backfill_for_user(
    user_id: UUID,
    *,
    max_pages: int = 200,
    page_size: int = 20,
    reset: bool = False,
) -> dict:
    """
    Resumable Backfill Agent for a single user:
    - Canonical backfill_status values: not_started, running, paused_rate_limit, completed, failed, needs_reconnect.
    - Never fails the scan on HTTP 429: saves exact cursor, records rate_limit_reset_at, and pauses cleanly.
    - Uses local pre-filter, trimmed bodies, content cache, and multi-mail batching.
    - Always exits via a guaranteed finally path so crashes/interrupted runs never stay stuck as 'running'.
    """
    settings = get_settings()

    async with user_sync_lock(user_id, ttl_seconds=600) as acquired:
        if not acquired:
            return {"locked": True, "user_id": str(user_id)}

        async with AsyncSessionLocal() as db:
            conn = (
                await db.execute(
                    select(GmailConnection).where(GmailConnection.user_id == user_id)
                )
            ).scalar_one_or_none()
            if not conn:
                return {"skipped": True, "reason": "not_connected"}
            if conn.connection_status == "needs_reconnect":
                conn.backfill_status = "needs_reconnect"
                await sync_conn_to_state(db, conn)
                await db.commit()
                return {"skipped": True, "reason": "needs_reconnect"}
            if conn.privacy_consented_at is None:
                return {"skipped": True, "reason": "consent_required"}

            now = datetime.now(timezone.utc)
            if reset:
                conn.backfill_page_token = None
                conn.backfill_scanned_count = 0
                conn.backfill_found_count = 0
                conn.backfill_total_estimate = 0
                conn.backfill_completed_at = None

            conn.backfill_status = "running"
            conn.backfill_last_heartbeat = now
            conn.rate_limit_reset_at = None
            conn.last_error_code = None
            if conn.backfill_started_at is None or reset:
                conn.backfill_started_at = now
            await sync_conn_to_state(db, conn)
            await db.commit()
            await _emit_backfill_ws(conn)

            run = AgentRun(
                agent_name="backfill_agent",
                user_id=user_id,
                status="running",
                started_at=now,
                emails_processed=0,
                detections_created=0,
                groq_calls=0,
            )
            db.add(run)
            await db.commit()
            run_id = run.id

            pages_done = 0
            emails_processed = 0
            found_count = 0
            total_found_in_run = 0
            groq_calls = 0
            rate_limited = False
            pause_reset_at: datetime | None = None
            last_error: str | None = None
            captured_history_id: str | None = conn.history_id
            completed_cleanly = False
            gmail_acct = conn.gmail_email.strip().lower()

            use_batching = (
                isinstance(getattr(settings, "groq_batch_size", 5), int)
                and settings.groq_batch_size > 1
                and getattr(email_sync_mod.classify_email, "__module__", "")
                == "app.automation.classifier_agent"
            )
            batch_size = settings.groq_batch_size if use_batching else 1

            try:
                while pages_done < max_pages:
                    conn_for_page = (
                        await db.execute(
                            select(GmailConnection).where(GmailConnection.user_id == user_id)
                        )
                    ).scalar_one()
                    conn_for_page.backfill_last_heartbeat = datetime.now(timezone.utc)
                    await db.commit()

                    messages, next_token, estimate, prof_hist_id = await fetch_gmail_message_page(
                        db,
                        conn_for_page,
                        query=BACKFILL_GMAIL_QUERY,
                        page_token=conn_for_page.backfill_page_token,
                        max_results=page_size,
                    )
                    if prof_hist_id and not captured_history_id:
                        captured_history_id = prof_hist_id

                    fresh_messages, _skipped = await filter_unprocessed_messages(
                        db,
                        user_id,
                        messages,
                        gmail_account_email=gmail_acct,
                    )
                    conn_row = (
                        await db.execute(
                            select(GmailConnection).where(GmailConnection.user_id == user_id)
                        )
                    ).scalar_one()
                    conn_row.backfill_total_estimate = max(
                        conn_row.backfill_total_estimate, estimate
                    )

                    page_processed = 0
                    need_ai: list[dict] = []

                    # Step 1: fast local pre-filter so non-job OTPs, receipts & newsletters never reach Groq
                    for msg in fresh_messages:
                        msg.setdefault("gmail_account_email", gmail_acct)
                        skip_local, skip_reason = local_prefilter_email(
                            msg.get("sender_email", ""),
                            msg.get("subject", ""),
                            msg.get("body_text", msg.get("snippet", "")),
                            msg.get("headers"),
                        )
                        if skip_local:
                            try:
                                await process_classified_message(
                                    db,
                                    user_id,
                                    msg,
                                    precomputed_classification=GroqClassificationResult(
                                        is_job_related=False,
                                        result_type="application_update",
                                        status="other",
                                        confidence=0.99,
                                        reason=skip_reason,
                                    ),
                                    groq_calls_used=0,
                                )
                                emails_processed += 1
                                page_processed += 1
                                await db.commit()
                            except Exception as msg_exc:
                                await db.rollback()
                                last_error = _sanitize_error(msg_exc)
                        else:
                            need_ai.append(msg)

                    # Step 2: classify remaining candidate emails (batched when enabled, else sequential)
                    if use_batching and need_ai:
                        for i in range(0, len(need_ai), batch_size):
                            chunk = need_ai[i : i + batch_size]
                            try:
                                batch_map, batch_calls = await classify_email_batch(
                                    chunk, user_id=user_id, priority="backfill"
                                )
                                groq_calls += batch_calls
                            except GroqRateLimitPausedError as pause_exc:
                                await db.rollback()
                                rate_limited = True
                                pause_reset_at = pause_exc.reset_at
                                last_error = "GroqRateLimit429"
                                break
                            except GroqBudgetExceededError as budget_exc:
                                await db.rollback()
                                rate_limited = True
                                pause_reset_at = (
                                    datetime.now(timezone.utc) + timedelta(hours=1)
                                ).replace(minute=0, second=0, microsecond=0)
                                last_error = _sanitize_error(budget_exc)
                                break
                            except httpx.HTTPStatusError as http_exc:
                                await db.rollback()
                                if http_exc.response is not None and http_exc.response.status_code == 429:
                                    rate_limited = True
                                    pause_reset_at = await sync_model_headers_from_groq(
                                        settings.groq_model,
                                        http_exc.response.headers,
                                        429,
                                    ) or (datetime.now(timezone.utc) + timedelta(seconds=60))
                                    last_error = "GroqRateLimit429"
                                    break
                                last_error = _sanitize_error(http_exc)
                                logger.warning(
                                    "Backfill batch HTTP error user=%s err=%s; continuing",
                                    user_id,
                                    last_error,
                                )
                                continue
                            except Exception as batch_exc:
                                await db.rollback()
                                last_error = _sanitize_error(batch_exc)
                                logger.warning(
                                    "Backfill batch error user=%s err=%s; continuing",
                                    user_id,
                                    last_error,
                                )
                                continue

                            for msg in chunk:
                                msg_cls = batch_map.get(str(msg["id"]))
                                if msg_cls is None:
                                    continue
                                try:
                                    msg_res = await process_classified_message(
                                        db,
                                        user_id,
                                        msg,
                                        precomputed_classification=msg_cls,
                                        groq_calls_used=0,
                                    )
                                    emails_processed += 1
                                    page_processed += 1
                                    if msg_res["is_job"] and msg_res["created_item"]:
                                        found_count += max(1, msg_res["job_openings_created"])
                                    await db.commit()
                                except Exception as msg_exc:
                                    await db.rollback()
                                    last_error = _sanitize_error(msg_exc)
                    else:
                        for msg in need_ai:
                            try:
                                msg_res = await process_classified_message(
                                    db, user_id, msg, priority="backfill"
                                )
                                groq_calls += msg_res["groq_calls"]
                                emails_processed += 1
                                page_processed += 1
                                if msg_res["is_job"] and msg_res["created_item"]:
                                    found_count += max(1, msg_res["job_openings_created"])
                                conn_hb = (
                                    await db.execute(
                                        select(GmailConnection).where(
                                            GmailConnection.user_id == user_id
                                        )
                                    )
                                ).scalar_one_or_none()
                                if conn_hb is not None:
                                    conn_hb.backfill_last_heartbeat = datetime.now(timezone.utc)
                                await db.commit()
                            except GroqRateLimitPausedError as pause_exc:
                                await db.rollback()
                                rate_limited = True
                                pause_reset_at = pause_exc.reset_at
                                last_error = "GroqRateLimit429"
                                break
                            except GroqBudgetExceededError as budget_exc:
                                await db.rollback()
                                rate_limited = True
                                pause_reset_at = (
                                    datetime.now(timezone.utc) + timedelta(hours=1)
                                ).replace(minute=0, second=0, microsecond=0)
                                last_error = _sanitize_error(budget_exc)
                                break
                            except httpx.HTTPStatusError as http_exc:
                                await db.rollback()
                                if http_exc.response is not None and http_exc.response.status_code == 429:
                                    rate_limited = True
                                    pause_reset_at = await sync_model_headers_from_groq(
                                        getattr(settings, "groq_model", "openai/gpt-oss-20b"),
                                        http_exc.response.headers,
                                        429,
                                    ) or (datetime.now(timezone.utc) + timedelta(seconds=60))
                                    last_error = "GroqRateLimit429"
                                    break
                                last_error = _sanitize_error(http_exc)
                                logger.warning(
                                    "Backfill HTTP error user=%s err=%s; continuing",
                                    user_id,
                                    last_error,
                                )
                            except Exception as msg_exc:
                                await db.rollback()
                                last_error = _sanitize_error(msg_exc)
                                logger.warning(
                                    "Backfill message failed user=%s err=%s; continuing",
                                    user_id,
                                    last_error,
                                )

                    conn_row = (
                        await db.execute(
                            select(GmailConnection).where(GmailConnection.user_id == user_id)
                        )
                    ).scalar_one()
                    conn_row.backfill_scanned_count += page_processed
                    conn_row.backfill_found_count += found_count
                    conn_row.backfill_last_heartbeat = datetime.now(timezone.utc)
                    total_found_in_run += found_count
                    found_count = 0

                    if rate_limited:
                        resume_dt = pause_reset_at or (datetime.now(timezone.utc) + timedelta(seconds=60))
                        conn_row.backfill_status = "paused_rate_limit"
                        conn_row.rate_limit_reset_at = resume_dt
                        conn_row.last_error_code = (
                            last_error[:64] if last_error else "GroqRateLimit429"
                        )
                        await sync_conn_to_state(db, conn_row)
                        await db.commit()
                        await _emit_backfill_ws(conn_row)
                        _schedule_backfill_resume(user_id, resume_dt)
                        break

                    conn_row.backfill_page_token = next_token
                    pages_done += 1

                    # Mark completed when there are no more pages OR an empty final page arrives
                    if not next_token or not messages:
                        finish_now = datetime.now(timezone.utc)
                        conn_row.backfill_status = "completed"
                        conn_row.backfill_page_token = None
                        conn_row.backfill_completed_at = finish_now
                        conn_row.backfill_last_heartbeat = finish_now
                        conn_row.last_synced_at = finish_now
                        conn_row.rate_limit_reset_at = None
                        conn_row.last_error_code = None
                        conn_row.backfill_total_estimate = conn_row.backfill_scanned_count
                        if captured_history_id:
                            conn_row.history_id = captured_history_id
                        await sync_conn_to_state(db, conn_row)
                        await db.commit()
                        completed_cleanly = True
                        await create_notification(
                            db=db,
                            user_id=user_id,
                            title="Inbox backfill scan complete",
                            message=(
                                f"Scanned {conn_row.backfill_scanned_count} messages and found "
                                f"{conn_row.backfill_found_count} recruitment/job updates. "
                                "Incremental 5-minute sync is now active."
                            ),
                            category="system",
                            link_to="/applications",
                            gmail_account_email=gmail_acct,
                            commit=True,
                        )
                        await _emit_backfill_ws(conn_row)
                        break

                    await sync_conn_to_state(db, conn_row)
                    await db.commit()
                    await _emit_backfill_ws(conn_row)

                # If max_pages cap stopped the loop before reaching the end, do not leave status stuck as 'running'
                if not completed_cleanly and not rate_limited:
                    conn_stop = (
                        await db.execute(
                            select(GmailConnection).where(GmailConnection.user_id == user_id)
                        )
                    ).scalar_one_or_none()
                    if conn_stop is not None and conn_stop.backfill_status == "running":
                        conn_stop.backfill_status = "failed"
                        conn_stop.last_error_code = "batch_limit_resume_needed"
                        conn_stop.backfill_last_heartbeat = datetime.now(timezone.utc)
                        await sync_conn_to_state(db, conn_stop)
                        await db.commit()
                        await _emit_backfill_ws(conn_stop)

                run_row = (
                    await db.execute(select(AgentRun).where(AgentRun.id == run_id))
                ).scalar_one_or_none()
                if run_row is not None:
                    if completed_cleanly:
                        run_row.status = "completed"
                    elif rate_limited:
                        run_row.status = "paused_rate_limit"
                    else:
                        run_row.status = "failed"
                    run_row.finished_at = datetime.now(timezone.utc)
                    run_row.emails_processed = emails_processed
                    run_row.detections_created = total_found_in_run
                    run_row.groq_calls = groq_calls
                    run_row.error_summary = last_error
                    await db.commit()

                return {
                    "user_id": str(user_id),
                    "pages": pages_done,
                    "emailsProcessed": emails_processed,
                    "foundCount": total_found_in_run,
                    "rateLimited": rate_limited,
                    "rateLimitResetAt": pause_reset_at.isoformat() if pause_reset_at else None,
                    "completed": completed_cleanly,
                }
            except GmailReconnectRequiredError as exc:
                await db.rollback()
                conn_rec = (
                    await db.execute(
                        select(GmailConnection).where(GmailConnection.user_id == user_id)
                    )
                ).scalar_one_or_none()
                if conn_rec is not None:
                    conn_rec.backfill_status = "needs_reconnect"
                    await sync_conn_to_state(db, conn_rec)
                run_row = (
                    await db.execute(select(AgentRun).where(AgentRun.id == run_id))
                ).scalar_one_or_none()
                if run_row is not None:
                    run_row.status = "failed"
                    run_row.finished_at = datetime.now(timezone.utc)
                    run_row.error_summary = _sanitize_error(exc)
                await db.commit()
                if conn_rec is not None:
                    await _emit_backfill_ws(conn_rec)
                return {"user_id": str(user_id), "needsReconnect": True}
            except Exception as exc:
                await db.rollback()
                err = _sanitize_error(exc)
                last_error = err
                conn_row = (
                    await db.execute(
                        select(GmailConnection).where(GmailConnection.user_id == user_id)
                    )
                ).scalar_one_or_none()
                if conn_row is not None:
                    conn_row.backfill_status = "failed"
                    conn_row.last_error_code = err[:64]
                    conn_row.backfill_last_heartbeat = datetime.now(timezone.utc)
                    await sync_conn_to_state(db, conn_row)
                run_row = (
                    await db.execute(select(AgentRun).where(AgentRun.id == run_id))
                ).scalar_one_or_none()
                if run_row is not None:
                    run_row.status = "failed"
                    run_row.finished_at = datetime.now(timezone.utc)
                    run_row.emails_processed = emails_processed
                    run_row.detections_created = total_found_in_run
                    run_row.groq_calls = groq_calls
                    run_row.error_summary = err
                await db.commit()
                if conn_row is not None:
                    await _emit_backfill_ws(conn_row)
                raise
            finally:
                # Guaranteed safety net so crashes/cancellations cannot leave backfill stuck as 'running'
                async with AsyncSessionLocal() as cleanup_db:
                    c_final = (
                        await cleanup_db.execute(
                            select(GmailConnection).where(GmailConnection.user_id == user_id)
                        )
                    ).scalar_one_or_none()
                    if c_final is not None and c_final.backfill_status == "running":
                        c_final.backfill_status = "failed"
                        c_final.last_error_code = (last_error or "worker_interrupted")[:64]
                        c_final.backfill_last_heartbeat = datetime.now(timezone.utc)
                        await sync_conn_to_state(cleanup_db, c_final)
                        await cleanup_db.commit()
                        await _emit_backfill_ws(c_final)
