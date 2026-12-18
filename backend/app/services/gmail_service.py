import asyncio
import base64
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import hmac
import logging
import re
import secrets
from typing import Any
from urllib.parse import urlencode
from uuid import UUID

import httpx
import jwt
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.gmail_connection import GmailConnection
from app.models.gmail_sync_state import GmailSyncState
from app.models.user import User
from app.schemas.settings import GmailConnectionOut
from app.services.notification_service import create_notification
from app.services.security import decrypt_secret, encrypt_secret

logger = logging.getLogger(__name__)


class GmailReconnectRequiredError(RuntimeError):
    """Raised when Google rejects or revokes stored OAuth credentials."""

GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me"

_SKIP_LABELS = {"SPAM", "TRASH", "CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL"}


def is_google_oauth_configured() -> bool:
    settings = get_settings()
    return bool(settings.google_client_id.strip() and settings.google_client_secret.strip())


def _get_gmail_redirect_uri() -> str:
    settings = get_settings()
    return settings.gmail_redirect_uri.strip() or settings.google_redirect_uri.strip()


def create_oauth_state(user_id: UUID, consented: bool = False) -> tuple[str, str]:
    settings = get_settings()
    nonce = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "purpose": "gmail_oauth",
        "nonce": nonce,
        "consented": consented,
        "exp": int((now + timedelta(minutes=15)).timestamp()),
    }
    signed = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return signed, nonce


def decode_oauth_state_details(state: str, cookie_nonce: str | None = None) -> tuple[UUID, bool]:
    settings = get_settings()
    try:
        payload = jwt.decode(state, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        if payload.get("purpose") != "gmail_oauth":
            raise ValueError("Invalid state purpose")
        if cookie_nonce is not None:
            token_nonce = payload.get("nonce", "")
            if not token_nonce or not hmac.compare_digest(token_nonce, cookie_nonce):
                raise ValueError("OAuth state nonce mismatch")
        return UUID(payload["sub"]), bool(payload.get("consented", False))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired Gmail OAuth state.",
        ) from exc


def verify_oauth_state(state: str, cookie_nonce: str | None = None) -> UUID:
    user_id, _ = decode_oauth_state_details(state, cookie_nonce=cookie_nonce)
    return user_id


def build_google_auth_url(user: User, signed_state: str | None = None) -> str:
    settings = get_settings()
    if not is_google_oauth_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.",
        )
    if signed_state is None:
        signed_state, _ = create_oauth_state(user.id)

    params = urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": _get_gmail_redirect_uri(),
            "response_type": "code",
            "scope": GMAIL_READONLY_SCOPE,
            "access_type": "offline",
            "prompt": "consent select_account",
            "state": signed_state,
        }
    )
    return f"{GOOGLE_AUTH_URL}?{params}"


async def _gmail_request_with_retry(
    client: httpx.AsyncClient,
    method: str,
    url: str,
    *,
    max_retries: int = 3,
    **kwargs: Any,
) -> httpx.Response:
    delay = 1.0
    last_exc: Exception | None = None
    for attempt in range(max_retries + 1):
        try:
            resp = await client.request(method, url, **kwargs)
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < max_retries:
                retry_after = resp.headers.get("Retry-After")
                wait_seconds = float(retry_after) if retry_after and retry_after.isdigit() else delay
                await asyncio.sleep(min(wait_seconds, 15.0))
                delay *= 2
                continue
            return resp
        except httpx.RequestError as exc:
            last_exc = exc
            if attempt < max_retries:
                await asyncio.sleep(delay)
                delay *= 2
                continue
            raise
    if last_exc:
        raise last_exc
    raise RuntimeError("Gmail request failed unexpectedly")


async def _revoke_google_token_best_effort(token: str | None) -> None:
    if not token:
        return
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            await client.post(
                "https://oauth2.googleapis.com/revoke",
                params={"token": token},
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
    except Exception:
        logger.debug("Best-effort Google token revocation failed; continuing local disconnect.")


async def sync_conn_to_state(db: AsyncSession, conn: GmailConnection) -> GmailSyncState:
    """Persist the connection's sync cursor and backfill progress into GmailSyncState."""
    normalized_email = conn.gmail_email.strip().lower()
    res = await db.execute(
        select(GmailSyncState).where(
            GmailSyncState.user_id == conn.user_id,
            GmailSyncState.gmail_email == normalized_email,
        )
    )
    state_row = res.scalar_one_or_none()
    if state_row is None:
        state_row = GmailSyncState(
            user_id=conn.user_id,
            gmail_email=normalized_email,
        )
        db.add(state_row)

    state_row.google_account_id = conn.google_account_id or state_row.google_account_id
    state_row.connection_status = conn.connection_status
    state_row.auto_scan_enabled = conn.auto_scan_enabled
    state_row.privacy_consented_at = conn.privacy_consented_at
    state_row.history_id = conn.history_id
    state_row.last_synced_at = conn.last_synced_at
    state_row.backfill_status = conn.backfill_status
    state_row.backfill_page_token = conn.backfill_page_token
    state_row.backfill_total_estimate = conn.backfill_total_estimate
    state_row.backfill_scanned_count = conn.backfill_scanned_count
    state_row.backfill_found_count = conn.backfill_found_count
    state_row.backfill_started_at = conn.backfill_started_at
    state_row.backfill_completed_at = conn.backfill_completed_at
    state_row.backfill_last_heartbeat = conn.backfill_last_heartbeat
    state_row.rate_limit_reset_at = conn.rate_limit_reset_at
    state_row.last_error_code = conn.last_error_code
    state_row.last_connected_at = datetime.now(timezone.utc)
    return state_row


async def exchange_code_and_save_connection(
    db: AsyncSession,
    code: str,
    state: str,
    cookie_nonce: str | None = None,
) -> GmailConnection:
    settings = get_settings()
    if not is_google_oauth_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured.",
        )
    user_id, consented = decode_oauth_state_details(state, cookie_nonce)

    async with httpx.AsyncClient(timeout=20.0) as client:
        token_resp = await _gmail_request_with_retry(
            client,
            "POST",
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": _get_gmail_redirect_uri(),
                "grant_type": "authorization_code",
            },
        )
        if token_resp.status_code != 200:
            logger.warning("Gmail OAuth token exchange failed with status %s", token_resp.status_code)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to exchange Gmail authorization code.",
            )
        token_data = token_resp.json()
        access_token = token_data["access_token"]
        refresh_token = token_data.get("refresh_token")
        expires_in = int(token_data.get("expires_in", 3600))
        scope_str = token_data.get("scope", GMAIL_READONLY_SCOPE)

        profile_resp = await _gmail_request_with_retry(
            client,
            "GET",
            f"{GMAIL_API_BASE}/profile",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        gmail_email = ""
        history_id: str | None = None
        google_account_id: str | None = None
        if profile_resp.status_code == 200:
            profile_json = profile_resp.json()
            gmail_email = profile_json.get("emailAddress", "")
            history_id = str(profile_json["historyId"]) if profile_json.get("historyId") else None

        try:
            tok_info_resp = await client.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"access_token": access_token},
            )
            if tok_info_resp.status_code == 200:
                ti = tok_info_resp.json()
                google_account_id = str(ti.get("sub") or ti.get("user_id") or "").strip() or None
                if not gmail_email and ti.get("email"):
                    gmail_email = str(ti["email"])
        except Exception:
            pass

    if not gmail_email:
        user_res = await db.execute(select(User).where(User.id == user_id))
        user_row = user_res.scalar_one_or_none()
        gmail_email = user_row.email if user_row else "connected@gmail.com"
    gmail_email = gmail_email.strip().lower()
    if not google_account_id:
        google_account_id = gmail_email

    expires_at = datetime.now(timezone.utc) + timedelta(seconds=expires_in)

    # Mark any previously active sync state rows for other Gmail accounts as disconnected (keep their data/cursors)
    other_states = (
        await db.execute(
            select(GmailSyncState).where(
                GmailSyncState.user_id == user_id,
                GmailSyncState.gmail_email != gmail_email,
            )
        )
    ).scalars().all()
    for st in other_states:
        st.connection_status = "disconnected"
        st.auto_scan_enabled = False

    # Look up persistent sync state for THIS Gmail account so reconnect never loses progress or rescans old mails
    saved_state = (
        await db.execute(
            select(GmailSyncState).where(
                GmailSyncState.user_id == user_id,
                GmailSyncState.gmail_email == gmail_email,
            )
        )
    ).scalar_one_or_none()
    if saved_state is None and google_account_id != gmail_email:
        saved_state = (
            await db.execute(
                select(GmailSyncState).where(
                    GmailSyncState.user_id == user_id,
                    GmailSyncState.google_account_id == google_account_id,
                )
            )
        ).scalar_one_or_none()

    existing_res = await db.execute(
        select(GmailConnection).where(GmailConnection.user_id == user_id)
    )
    conn = existing_res.scalar_one_or_none()

    now_utc = datetime.now(timezone.utc)

    def _restored_backfill_status(st: GmailSyncState) -> str:
        raw = (st.backfill_status or "not_started").strip().lower()
        if raw == "completed" or (st.backfill_completed_at is not None and not st.backfill_page_token):
            return "completed"
        if raw == "paused_rate_limit":
            if st.rate_limit_reset_at is not None:
                rt = (
                    st.rate_limit_reset_at.astimezone(timezone.utc)
                    if st.rate_limit_reset_at.tzinfo
                    else st.rate_limit_reset_at.replace(tzinfo=timezone.utc)
                )
                if rt > now_utc:
                    return "paused_rate_limit"
            return "not_started"
        if raw in ("needs_reconnect", "running"):
            return "not_started"
        return raw if raw in ("not_started", "failed") else "not_started"

    if conn:
        switched_account = conn.gmail_email.lower() != gmail_email.lower()
        conn.gmail_email = gmail_email
        conn.google_account_id = google_account_id
        conn.encrypted_access_token = encrypt_secret(access_token)
        if refresh_token:
            conn.encrypted_refresh_token = encrypt_secret(refresh_token)
        conn.token_expires_at = expires_at
        conn.scopes = scope_str
        conn.auto_scan_enabled = True
        conn.connection_status = "connected"
        conn.last_error_code = None
        if switched_account:
            if saved_state is not None:
                conn.history_id = saved_state.history_id or history_id
                conn.last_synced_at = saved_state.last_synced_at
                conn.backfill_status = _restored_backfill_status(saved_state)
                conn.backfill_page_token = saved_state.backfill_page_token
                conn.backfill_scanned_count = saved_state.backfill_scanned_count
                conn.backfill_found_count = saved_state.backfill_found_count
                conn.backfill_total_estimate = saved_state.backfill_total_estimate
                conn.backfill_started_at = saved_state.backfill_started_at
                conn.backfill_completed_at = saved_state.backfill_completed_at
                conn.backfill_last_heartbeat = saved_state.backfill_last_heartbeat
                conn.rate_limit_reset_at = saved_state.rate_limit_reset_at
                if saved_state.privacy_consented_at is not None:
                    conn.privacy_consented_at = saved_state.privacy_consented_at
            else:
                conn.backfill_status = "not_started"
                conn.backfill_page_token = None
                conn.backfill_scanned_count = 0
                conn.backfill_found_count = 0
                conn.backfill_total_estimate = 0
                conn.backfill_started_at = None
                conn.backfill_completed_at = None
                conn.backfill_last_heartbeat = None
                conn.rate_limit_reset_at = None
                conn.last_synced_at = None
                conn.history_id = history_id
        else:
            # Keep saved history_id if already known so emails during disconnect are still synced!
            if not conn.history_id and history_id:
                conn.history_id = history_id
            if conn.connection_status == "connected" and conn.backfill_status == "needs_reconnect":
                if conn.backfill_completed_at is not None and not conn.backfill_page_token:
                    conn.backfill_status = "completed"
                else:
                    conn.backfill_status = "not_started"
        if consented and conn.privacy_consented_at is None:
            conn.privacy_consented_at = now_utc
    else:
        conn = GmailConnection(
            user_id=user_id,
            gmail_email=gmail_email,
            google_account_id=google_account_id,
            encrypted_access_token=encrypt_secret(access_token),
            encrypted_refresh_token=encrypt_secret(refresh_token) if refresh_token else None,
            token_expires_at=expires_at,
            scopes=scope_str,
            auto_scan_enabled=True,
            connection_status="connected",
            privacy_consented_at=(
                (saved_state.privacy_consented_at if saved_state else None)
                or (now_utc if consented else None)
            ),
            backfill_status=_restored_backfill_status(saved_state) if saved_state else "not_started",
            history_id=(saved_state.history_id if saved_state and saved_state.history_id else history_id),
            last_synced_at=saved_state.last_synced_at if saved_state else None,
            backfill_page_token=saved_state.backfill_page_token if saved_state else None,
            backfill_total_estimate=saved_state.backfill_total_estimate if saved_state else 0,
            backfill_scanned_count=saved_state.backfill_scanned_count if saved_state else 0,
            backfill_found_count=saved_state.backfill_found_count if saved_state else 0,
            backfill_started_at=saved_state.backfill_started_at if saved_state else None,
            backfill_completed_at=saved_state.backfill_completed_at if saved_state else None,
            backfill_last_heartbeat=saved_state.backfill_last_heartbeat if saved_state else None,
            rate_limit_reset_at=saved_state.rate_limit_reset_at if saved_state else None,
        )
        db.add(conn)

    await db.flush()
    await sync_conn_to_state(db, conn)
    await db.commit()
    await db.refresh(conn)
    return conn


async def mark_connection_needs_reconnect(
    db: AsyncSession,
    conn: GmailConnection,
    error_code: str = "google_token_revoked_or_expired",
) -> None:
    already_flagged = conn.connection_status == "needs_reconnect"
    conn.connection_status = "needs_reconnect"
    conn.auto_scan_enabled = False
    conn.last_error_code = error_code[:64]
    if conn.backfill_status == "running":
        conn.backfill_status = "failed"
    conn.backfill_last_heartbeat = datetime.now(timezone.utc)
    await sync_conn_to_state(db, conn)
    await db.commit()
    if not already_flagged:
        await create_notification(
            db=db,
            user_id=conn.user_id,
            title="Gmail connection needs reconnect",
            message=(
                "Your Google read-only access expired or was revoked. "
                "Open Settings to reconnect Gmail and resume scanning."
            ),
            category="system",
            link_to="/settings",
            commit=True,
        )


async def get_valid_access_token(
    db: AsyncSession, conn: GmailConnection, *, force_refresh: bool = False
) -> str:
    if conn.connection_status == "needs_reconnect":
        raise GmailReconnectRequiredError("Gmail connection needs reconnect.")

    now = datetime.now(timezone.utc)
    if not force_refresh and conn.token_expires_at:
        expires = (
            conn.token_expires_at.astimezone(timezone.utc)
            if conn.token_expires_at.tzinfo
            else conn.token_expires_at.replace(tzinfo=timezone.utc)
        )
        if expires > now + timedelta(minutes=2):
            return decrypt_secret(conn.encrypted_access_token)

    if not conn.encrypted_refresh_token:
        if force_refresh:
            await mark_connection_needs_reconnect(db, conn, "missing_refresh_token")
            raise GmailReconnectRequiredError("Missing Gmail refresh token; reconnect required.")
        return decrypt_secret(conn.encrypted_access_token)

    settings = get_settings()
    refresh_token = decrypt_secret(conn.encrypted_refresh_token)
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await _gmail_request_with_retry(
            client,
            "POST",
            GOOGLE_TOKEN_URL,
            data={
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
        )
        if resp.status_code in (400, 401):
            await mark_connection_needs_reconnect(db, conn, "google_token_revoked_or_expired")
            raise GmailReconnectRequiredError("Google refresh token expired or revoked.")
        if resp.status_code != 200:
            raise RuntimeError(f"Failed to refresh Gmail OAuth token (HTTP {resp.status_code})")
        data = resp.json()
        new_access_token = data["access_token"]
        expires_in = int(data.get("expires_in", 3600))
        conn.encrypted_access_token = encrypt_secret(new_access_token)
        if data.get("refresh_token"):
            conn.encrypted_refresh_token = encrypt_secret(data["refresh_token"])
        conn.token_expires_at = now + timedelta(seconds=expires_in)
        conn.connection_status = "connected"
        conn.last_error_code = None
        await db.commit()
        return new_access_token


def _decode_base64_url(data: str) -> str:
    padded = data + "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode(padded.encode("utf-8")).decode("utf-8", errors="ignore")


_URL_IN_TEXT_RE = re.compile(r"https://[^\s\"'<>)\]]+")


def _extract_body_and_links(payload: dict[str, Any]) -> tuple[str, list[str]]:
    """Extract readable plain text (or tag-stripped HTML) and any https URLs without fetching them."""
    urls: list[str] = []

    def _walk(node: dict[str, Any]) -> tuple[str, str]:
        mime = node.get("mimeType", "")
        body_data = node.get("body", {}).get("data")
        plain = ""
        html = ""
        if mime == "text/plain" and body_data:
            plain = _decode_base64_url(body_data)
            urls.extend(_URL_IN_TEXT_RE.findall(plain))
        elif mime == "text/html" and body_data:
            raw_html = _decode_base64_url(body_data)
            urls.extend(_URL_IN_TEXT_RE.findall(raw_html))
            html = re.sub(r"<[^>]+>", " ", raw_html)
        for part in node.get("parts", []) or []:
            p_txt, h_txt = _walk(part)
            if p_txt and not plain:
                plain = p_txt
            if h_txt and not html:
                html = h_txt
        return plain, html

    plain_text, html_text = _walk(payload)
    seen_urls: list[str] = []
    for u in urls:
        clean_u = u.rstrip(".,;:")
        if clean_u not in seen_urls:
            seen_urls.append(clean_u)
        if len(seen_urls) >= 15:
            break
    return (plain_text or html_text), seen_urls


def _normalize_backfill_status(conn: GmailConnection) -> str:
    if conn.connection_status == "needs_reconnect":
        return "needs_reconnect"
    raw = (conn.backfill_status or "not_started").strip().lower()
    if raw == "idle":
        return "not_started"
    if raw == "rate_limit_paused":
        return "paused_rate_limit"
    if raw in {
        "not_started",
        "running",
        "paused_rate_limit",
        "completed",
        "failed",
        "needs_reconnect",
    }:
        return raw
    return "not_started"


async def expire_stale_backfill_if_needed(db: AsyncSession, conn: GmailConnection) -> bool:
    """
    If a backfill run has been marked 'running' with no heartbeat for > 10 minutes
    (e.g., hard worker crash), mark it failed ('stale_worker_timeout') so the banner
    does not stay stuck forever and the scan can resume cleanly.
    """
    if conn.backfill_status != "running":
        return False
    now = datetime.now(timezone.utc)
    hb = conn.backfill_last_heartbeat or conn.backfill_started_at or conn.updated_at
    if hb is not None and hb.tzinfo is None:
        hb = hb.replace(tzinfo=timezone.utc)
    if hb is None or (now - hb) > timedelta(minutes=10):
        conn.backfill_status = "failed"
        conn.last_error_code = "stale_worker_timeout"
        await sync_conn_to_state(db, conn)
        await db.commit()
        await db.refresh(conn)
        return True
    return False


def _to_connection_out(
    conn: GmailConnection | None,
    last_sync_state: GmailSyncState | None = None,
) -> GmailConnectionOut:
    if not conn:
        return GmailConnectionOut(
            connected=False,
            connection_status="disconnected",
            email=None,
            previous_email=last_sync_state.gmail_email if last_sync_state else None,
            scopes=None,
            last_synced_at=last_sync_state.last_synced_at if last_sync_state else None,
            auto_scan_enabled=False,
            privacy_consented_at=last_sync_state.privacy_consented_at if last_sync_state else None,
            backfill_status="not_started",
            backfill_total_estimate=last_sync_state.backfill_total_estimate if last_sync_state else 0,
            backfill_scanned_count=last_sync_state.backfill_scanned_count if last_sync_state else 0,
            backfill_found_count=last_sync_state.backfill_found_count if last_sync_state else 0,
            backfill_started_at=last_sync_state.backfill_started_at if last_sync_state else None,
            backfill_completed_at=last_sync_state.backfill_completed_at if last_sync_state else None,
            backfill_last_heartbeat=last_sync_state.backfill_last_heartbeat if last_sync_state else None,
            rate_limit_reset_at=None,
            last_error_code=None,
            last_error=None,
        )
    return GmailConnectionOut(
        connected=True,
        connection_status=conn.connection_status,
        email=conn.gmail_email,
        previous_email=conn.gmail_email,
        scopes=conn.scopes,
        last_synced_at=conn.last_synced_at,
        auto_scan_enabled=conn.auto_scan_enabled,
        privacy_consented_at=conn.privacy_consented_at,
        backfill_status=_normalize_backfill_status(conn),
        backfill_total_estimate=conn.backfill_total_estimate,
        backfill_scanned_count=conn.backfill_scanned_count,
        backfill_found_count=conn.backfill_found_count,
        backfill_started_at=conn.backfill_started_at,
        backfill_completed_at=conn.backfill_completed_at,
        backfill_last_heartbeat=conn.backfill_last_heartbeat,
        rate_limit_reset_at=conn.rate_limit_reset_at,
        last_error_code=conn.last_error_code,
        last_error=conn.last_error_code,
    )


async def _authed_gmail_get(
    client: httpx.AsyncClient,
    db: AsyncSession,
    conn: GmailConnection,
    token_holder: list[str],
    url: str,
    params: dict[str, Any] | None = None,
) -> httpx.Response:
    resp = await _gmail_request_with_retry(
        client,
        "GET",
        url,
        headers={"Authorization": f"Bearer {token_holder[0]}"},
        params=params,
    )
    if resp.status_code == 401:
        if not conn.encrypted_refresh_token:
            await mark_connection_needs_reconnect(db, conn, "google_token_expired")
            raise GmailReconnectRequiredError("Gmail access token expired.")
        token_holder[0] = await get_valid_access_token(db, conn, force_refresh=True)
        resp = await _gmail_request_with_retry(
            client,
            "GET",
            url,
            headers={"Authorization": f"Bearer {token_holder[0]}"},
            params=params,
        )
        if resp.status_code == 401:
            await mark_connection_needs_reconnect(db, conn, "google_token_rejected")
            raise GmailReconnectRequiredError("Google rejected refreshed Gmail token.")
    return resp


_RFC822_MSGID_SAFE_RE = re.compile(r"^[a-zA-Z0-9._~+=@-]{3,255}$")


def normalize_rfc822_msgid(raw_value: str | None) -> str | None:
    """Strip < > brackets from an RFC822 Message-ID and enforce strict safe characters."""
    if not raw_value:
        return None
    cleaned = raw_value.strip().strip("<>").strip()
    if not cleaned or not _RFC822_MSGID_SAFE_RE.match(cleaned):
        return None
    return cleaned


async def _hydrate_messages(
    client: httpx.AsyncClient,
    db: AsyncSession,
    conn: GmailConnection,
    token_holder: list[str],
    message_ids: list[str],
    max_results: int,
) -> list[dict[str, Any]]:
    messages: list[dict[str, Any]] = []
    for msg_id in message_ids[:max_results]:
        detail_resp = await _authed_gmail_get(
            client,
            db,
            conn,
            token_holder,
            f"{GMAIL_API_BASE}/messages/{msg_id}",
            params={"format": "full"},
        )
        if detail_resp.status_code != 200:
            continue
        payload = detail_resp.json()
        labels = set(payload.get("labelIds", []))
        if labels & _SKIP_LABELS:
            continue

        msg_payload = payload.get("payload", {})
        hdrs = {
            h["name"].lower(): h["value"]
            for h in msg_payload.get("headers", [])
        }
        date_raw = hdrs.get("date", "")
        try:
            received_at = parsedate_to_datetime(date_raw)
            if received_at.tzinfo is None:
                received_at = received_at.replace(tzinfo=timezone.utc)
        except Exception:
            received_at = datetime.now(timezone.utc)

        raw_body, candidate_urls = _extract_body_and_links(msg_payload)
        body_text = re.sub(r"\s+", " ", raw_body).strip()[:2000]
        snippet = payload.get("snippet", "")
        classification_text = body_text or snippet
        rfc822_msgid = normalize_rfc822_msgid(hdrs.get("message-id"))
        thread_id = payload.get("threadId")

        messages.append(
            {
                "id": msg_id,
                "thread_id": thread_id,
                "rfc822_message_id": rfc822_msgid,
                "thread_verified": bool(thread_id),
                "sender_email": hdrs.get("from", "unknown@sender"),
                "subject": hdrs.get("subject", "(No Subject)"),
                "snippet": snippet,
                "body_text": classification_text,
                "received_at": received_at,
                "headers": hdrs,
                "candidate_urls": candidate_urls,
            }
        )
    return messages


async def fetch_recent_gmail_messages(
    db: AsyncSession,
    conn: GmailConnection,
    max_results: int = 20,
    *,
    force_query_fallback: bool = False,
) -> tuple[list[dict[str, Any]], str | None]:
    token_holder = [await get_valid_access_token(db, conn)]
    message_ids: list[str] = []
    latest_history_id: str | None = conn.history_id

    async with httpx.AsyncClient(timeout=25.0) as client:
        used_history = False
        if conn.history_id and not force_query_fallback:
            hist_resp = await _authed_gmail_get(
                client,
                db,
                conn,
                token_holder,
                f"{GMAIL_API_BASE}/history",
                params={
                    "startHistoryId": conn.history_id,
                    "historyTypes": "messageAdded",
                    "maxResults": max_results,
                },
            )
            if hist_resp.status_code == 200:
                used_history = True
                hist_json = hist_resp.json()
                if hist_json.get("historyId"):
                    latest_history_id = str(hist_json["historyId"])
                seen: set[str] = set()
                for entry in hist_json.get("history", []):
                    for added in entry.get("messagesAdded", []):
                        msg_obj = added.get("message", {})
                        msg_id = msg_obj.get("id")
                        labels = set(msg_obj.get("labelIds", []))
                        if msg_id and msg_id not in seen and not (labels & _SKIP_LABELS):
                            seen.add(msg_id)
                            message_ids.append(msg_id)
            elif hist_resp.status_code in (404, 410):
                logger.info(
                    "Gmail historyId expired for user=%s; falling back to timestamp query",
                    conn.user_id,
                )
                conn.history_id = None
                latest_history_id = None

        if not used_history:
            if conn.last_synced_at:
                last_utc = (
                    conn.last_synced_at.astimezone(timezone.utc)
                    if conn.last_synced_at.tzinfo
                    else conn.last_synced_at.replace(tzinfo=timezone.utc)
                )
                after_epoch = int((last_utc - timedelta(minutes=10)).timestamp())
                query = f"-in:spam -in:trash -category:promotions -category:social after:{after_epoch}"
            else:
                query = "-in:spam -in:trash -category:promotions -category:social newer_than:7d"

            list_resp = await _authed_gmail_get(
                client,
                db,
                conn,
                token_holder,
                f"{GMAIL_API_BASE}/messages",
                params={"maxResults": max_results, "q": query},
            )
            if list_resp.status_code != 200:
                raise RuntimeError(f"Gmail list messages failed: HTTP {list_resp.status_code}")

            message_ids = [ref["id"] for ref in list_resp.json().get("messages", [])]

            prof_resp = await _authed_gmail_get(
                client, db, conn, token_holder, f"{GMAIL_API_BASE}/profile"
            )
            if prof_resp.status_code == 200 and prof_resp.json().get("historyId"):
                latest_history_id = str(prof_resp.json()["historyId"])

        messages = await _hydrate_messages(
            client, db, conn, token_holder, message_ids, max_results
        )

    return messages, latest_history_id


async def fetch_gmail_message_page(
    db: AsyncSession,
    conn: GmailConnection,
    query: str,
    page_token: str | None = None,
    max_results: int = 20,
) -> tuple[list[dict[str, Any]], str | None, int, str | None]:
    """
    Fetch one page of Gmail messages matching `query` (newest first).
    Returns (messages, next_page_token, result_size_estimate, profile_history_id).
    """
    token_holder = [await get_valid_access_token(db, conn)]
    async with httpx.AsyncClient(timeout=25.0) as client:
        params: dict[str, Any] = {"maxResults": max_results, "q": query}
        if page_token:
            params["pageToken"] = page_token
        list_resp = await _authed_gmail_get(
            client,
            db,
            conn,
            token_holder,
            f"{GMAIL_API_BASE}/messages",
            params=params,
        )
        if list_resp.status_code != 200:
            raise RuntimeError(f"Gmail backfill list failed: HTTP {list_resp.status_code}")

        list_json = list_resp.json()
        message_ids = [ref["id"] for ref in list_json.get("messages", [])]
        next_token = list_json.get("nextPageToken")
        estimate = int(list_json.get("resultSizeEstimate") or len(message_ids))

        profile_history_id: str | None = None
        if not page_token:
            prof_resp = await _authed_gmail_get(
                client, db, conn, token_holder, f"{GMAIL_API_BASE}/profile"
            )
            if prof_resp.status_code == 200 and prof_resp.json().get("historyId"):
                profile_history_id = str(prof_resp.json()["historyId"])

        messages = await _hydrate_messages(
            client, db, conn, token_holder, message_ids, max_results
        )

    return messages, next_token, estimate, profile_history_id


async def get_connection_status(db: AsyncSession, user: User) -> GmailConnectionOut:
    res = await db.execute(select(GmailConnection).where(GmailConnection.user_id == user.id))
    conn = res.scalar_one_or_none()
    if conn is not None:
        await expire_stale_backfill_if_needed(db, conn)
        return _to_connection_out(conn)
    state_res = await db.execute(
        select(GmailSyncState)
        .where(GmailSyncState.user_id == user.id)
        .order_by(GmailSyncState.updated_at.desc())
        .limit(1)
    )
    return _to_connection_out(None, last_sync_state=state_res.scalar_one_or_none())


async def disconnect_gmail(db: AsyncSession, user: User) -> GmailConnectionOut:
    """
    Revoke Google tokens, delete stored OAuth credentials ONLY, set sync state to
    'disconnected', and preserve all emails, applications, job openings, notifications,
    and saved sync cursors (history_id, last_synced_at, backfill_page_token).
    """
    res = await db.execute(select(GmailConnection).where(GmailConnection.user_id == user.id))
    conn = res.scalar_one_or_none()
    saved_state: GmailSyncState | None = None
    if conn:
        token_to_revoke: str | None = None
        try:
            if conn.encrypted_refresh_token:
                token_to_revoke = decrypt_secret(conn.encrypted_refresh_token)
            elif conn.encrypted_access_token:
                token_to_revoke = decrypt_secret(conn.encrypted_access_token)
        except Exception:
            token_to_revoke = None
        await _revoke_google_token_best_effort(token_to_revoke)

        conn.connection_status = "disconnected"
        conn.auto_scan_enabled = False
        if conn.backfill_status == "running":
            conn.backfill_status = "failed"
            conn.last_error_code = "disconnected_while_scanning"
        saved_state = await sync_conn_to_state(db, conn)
        await db.delete(conn)
        await db.commit()
    else:
        state_res = await db.execute(
            select(GmailSyncState)
            .where(GmailSyncState.user_id == user.id)
            .order_by(GmailSyncState.updated_at.desc())
            .limit(1)
        )
        saved_state = state_res.scalar_one_or_none()
    return _to_connection_out(None, last_sync_state=saved_state)


async def update_gmail_preferences(
    db: AsyncSession, user: User, auto_scan_enabled: bool
) -> GmailConnectionOut:
    res = await db.execute(select(GmailConnection).where(GmailConnection.user_id == user.id))
    conn = res.scalar_one_or_none()
    if not conn:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Connect Gmail before changing sync preferences.",
        )
    conn.auto_scan_enabled = auto_scan_enabled
    await sync_conn_to_state(db, conn)
    await db.commit()
    await db.refresh(conn)
    return _to_connection_out(conn)


async def record_privacy_consent(db: AsyncSession, user: User) -> GmailConnectionOut:
    res = await db.execute(select(GmailConnection).where(GmailConnection.user_id == user.id))
    conn = res.scalar_one_or_none()
    if not conn:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Connect Gmail before recording scan consent.",
        )
    if conn.privacy_consented_at is None:
        conn.privacy_consented_at = datetime.now(timezone.utc)
        await sync_conn_to_state(db, conn)
        await db.commit()
        await db.refresh(conn)
    return _to_connection_out(conn)
