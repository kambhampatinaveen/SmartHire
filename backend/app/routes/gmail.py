import asyncio
import os
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import JSONResponse, RedirectResponse
import redis.asyncio as aioredis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.automation.backfill_agent import run_backfill_for_user
from app.automation.email_sync import sync_user_gmail_by_id, sync_user_gmail_isolated
from app.automation.tasks import run_user_backfill_task, sync_user_gmail_task
from app.config import get_settings
from app.database import get_db
from app.models.gmail_connection import GmailConnection
from app.models.user import User
from app.schemas.settings import (
    DataDeletionOut,
    GmailAuthUrlOut,
    GmailConnectionOut,
    GmailPreferencesUpdate,
)
from app.services import gmail_service, settings_service
from app.services.rate_limiter import enforce_rate_limit
from app.services.security import get_current_user

# Primary Phase 3 routes: /api/gmail/*
gmail_router = APIRouter(prefix="/gmail", tags=["gmail"])

# Legacy compatibility routes: /api/v1/integrations/gmail/*
router = APIRouter(prefix="/integrations/gmail", tags=["gmail"])


def _set_gmail_state_cookie(response: RedirectResponse | JSONResponse, nonce: str) -> None:
    settings = get_settings()
    is_prod = settings.environment.lower() != "development"
    response.set_cookie(
        key=settings.gmail_oauth_state_cookie_name,
        value=nonce,
        httponly=True,
        secure=is_prod,
        samesite="lax",
        max_age=900,
        path="/",
    )


async def _enqueue_backfill(user_id: UUID, *, reset: bool = False) -> None:
    if "PYTEST_CURRENT_TEST" in os.environ:
        return
    settings = get_settings()
    try:
        r = aioredis.from_url(settings.redis_url, decode_responses=True)
        await r.ping()
        await r.aclose()
        run_user_backfill_task.delay(str(user_id), reset=reset)
        return
    except Exception:
        pass
    asyncio.create_task(run_backfill_for_user(user_id, reset=reset))


async def _enqueue_incremental_sync(user_id: UUID) -> None:
    if "PYTEST_CURRENT_TEST" in os.environ:
        return
    settings = get_settings()
    try:
        r = aioredis.from_url(settings.redis_url, decode_responses=True)
        await r.ping()
        await r.aclose()
        sync_user_gmail_task.delay(str(user_id))
        return
    except Exception:
        pass
    asyncio.create_task(sync_user_gmail_isolated(user_id))


@gmail_router.get("/connect")
async def connect_gmail(
    mode: str = Query(default="redirect"),
    consent: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
):
    configured = gmail_service.is_google_oauth_configured()
    signed_state, nonce = gmail_service.create_oauth_state(
        current_user.id, consented=consent
    )
    auth_url = gmail_service.build_google_auth_url(current_user, signed_state=signed_state)

    if mode == "json":
        resp = JSONResponse(
            content=GmailAuthUrlOut(auth_url=auth_url, configured=configured).model_dump(
                by_alias=True
            )
        )
        _set_gmail_state_cookie(resp, nonce)
        return resp

    redirect = RedirectResponse(url=auth_url, status_code=status.HTTP_302_FOUND)
    _set_gmail_state_cookie(redirect, nonce)
    return redirect


@gmail_router.get("/callback")
async def gmail_callback(
    request: Request,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    is_prod = settings.environment.lower() != "development"

    def _finish_redirect(query: str) -> RedirectResponse:
        resp = RedirectResponse(
            url=f"{settings.frontend_url}/settings?{query}",
            status_code=status.HTTP_302_FOUND,
        )
        resp.delete_cookie(
            key=settings.gmail_oauth_state_cookie_name,
            path="/",
            httponly=True,
            secure=is_prod,
            samesite="lax",
        )
        return resp

    if error or not code or not state:
        return _finish_redirect(
            "gmail_error=cancelled" if error == "access_denied" else "gmail_error=oauth_failed"
        )

    cookie_nonce = request.cookies.get(settings.gmail_oauth_state_cookie_name)
    try:
        conn = await gmail_service.exchange_code_and_save_connection(
            db, code=code, state=state, cookie_nonce=cookie_nonce
        )
        if conn.privacy_consented_at is not None:
            if conn.backfill_status == "completed":
                await _enqueue_incremental_sync(conn.user_id)
            elif conn.backfill_status == "paused_rate_limit":
                now_utc = datetime.now(timezone.utc)
                reset_at = conn.rate_limit_reset_at
                if reset_at is not None and reset_at.tzinfo is None:
                    reset_at = reset_at.replace(tzinfo=timezone.utc)
                if reset_at is None or reset_at <= now_utc:
                    await _enqueue_backfill(conn.user_id, reset=False)
            elif conn.backfill_status in (
                "not_started",
                "idle",
                "failed",
            ):
                await _enqueue_backfill(conn.user_id, reset=False)
    except HTTPException:
        return _finish_redirect("gmail_error=oauth_failed")
    except Exception:
        return _finish_redirect("gmail_error=oauth_failed")

    return _finish_redirect("gmail=connected")


@gmail_router.get("/status", response_model=GmailConnectionOut)
async def get_gmail_status(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await gmail_service.get_connection_status(db, current_user)


@gmail_router.post("/disconnect", response_model=GmailConnectionOut)
@gmail_router.delete("/disconnect", response_model=GmailConnectionOut)
async def disconnect_gmail_endpoint(
    purge_data: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if purge_data:
        await settings_service.delete_user_synced_data(db, current_user)
        return await gmail_service.get_connection_status(db, current_user)
    return await gmail_service.disconnect_gmail(db, current_user)


@gmail_router.delete("/data", response_model=DataDeletionOut)
async def delete_gmail_data_endpoint(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await settings_service.delete_user_synced_data(db, current_user)


@gmail_router.post("/consent", response_model=GmailConnectionOut)
async def record_gmail_consent_endpoint(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    conn_out = await gmail_service.record_privacy_consent(db, current_user)
    if conn_out.backfill_status in ("not_started", "idle", "failed"):
        await _enqueue_backfill(current_user.id, reset=False)
    return conn_out


@gmail_router.get("/backfill-status", response_model=GmailConnectionOut)
async def get_backfill_status_endpoint(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await gmail_service.get_connection_status(db, current_user)


@gmail_router.post("/rescan", response_model=GmailConnectionOut)
@gmail_router.post("/run-backfill", response_model=GmailConnectionOut)
async def rescan_gmail_endpoint(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit(
        f"gmail:rescan:{current_user.id}",
        max_requests=3,
        window_seconds=60,
        detail="Rescan rate limit exceeded. Please wait before starting another full scan.",
    )
    conn = (
        await db.execute(select(GmailConnection).where(GmailConnection.user_id == current_user.id))
    ).scalar_one_or_none()
    if not conn:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Connect Gmail before starting a backfill rescan.",
        )
    if conn.connection_status == "needs_reconnect":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Gmail connection needs reconnect before rescanning.",
        )
    if conn.privacy_consented_at is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please confirm the privacy consent checkbox before scanning emails.",
        )
    should_reset = conn.backfill_status == "completed" or not conn.backfill_page_token
    if should_reset:
        conn.backfill_page_token = None
        conn.backfill_scanned_count = 0
        conn.backfill_found_count = 0
        conn.backfill_total_estimate = 0
    conn.backfill_status = "running"
    conn.backfill_started_at = conn.backfill_started_at or datetime.now(timezone.utc)
    conn.backfill_completed_at = None
    conn.backfill_last_heartbeat = datetime.now(timezone.utc)
    conn.rate_limit_reset_at = None
    conn.last_error_code = None
    await gmail_service.sync_conn_to_state(db, conn)
    await db.commit()
    await db.refresh(conn)
    await _enqueue_backfill(current_user.id, reset=should_reset)
    return await gmail_service.get_connection_status(db, current_user)


@gmail_router.post("/sync")
async def sync_gmail_endpoint(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit(
        f"gmail:sync:{current_user.id}",
        max_requests=6,
        window_seconds=60,
        detail="Gmail sync rate limit exceeded. Please wait before syncing again.",
    )
    summary = await sync_user_gmail_by_id(db, current_user.id)
    conn_status = await gmail_service.get_connection_status(db, current_user)
    return {
        "connection": conn_status.model_dump(by_alias=True, mode="json"),
        "sync": summary,
    }


@gmail_router.patch("/preferences", response_model=GmailConnectionOut)
async def update_gmail_preferences_endpoint(
    payload: GmailPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await gmail_service.update_gmail_preferences(
        db, current_user, payload.auto_scan_enabled
    )


# Legacy /api/v1/integrations/gmail/* routes
@router.get("/auth-url", response_model=GmailAuthUrlOut)
async def get_gmail_auth_url(current_user: User = Depends(get_current_user)):
    configured = gmail_service.is_google_oauth_configured()
    signed_state, nonce = gmail_service.create_oauth_state(current_user.id)
    auth_url = gmail_service.build_google_auth_url(current_user, signed_state=signed_state)
    resp = JSONResponse(
        content=GmailAuthUrlOut(auth_url=auth_url, configured=configured).model_dump(
            by_alias=True
        )
    )
    _set_gmail_state_cookie(resp, nonce)
    return resp


@router.get("/callback")
async def gmail_oauth_callback_legacy(
    request: Request,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    return await gmail_callback(request=request, code=code, state=state, error=error, db=db)


@router.delete("", response_model=GmailConnectionOut)
async def disconnect_gmail_legacy(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await gmail_service.disconnect_gmail(db, current_user)


@router.post("/sync")
async def sync_gmail_now_legacy(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await sync_gmail_endpoint(current_user=current_user, db=db)


@router.patch("/preferences", response_model=GmailConnectionOut)
async def update_gmail_preferences_legacy(
    payload: GmailPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await gmail_service.update_gmail_preferences(
        db, current_user, payload.auto_scan_enabled
    )
