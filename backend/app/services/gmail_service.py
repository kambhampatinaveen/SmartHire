from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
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
from app.models.user import User
from app.schemas.settings import GmailConnectionOut
from app.services.security import decrypt_secret, encrypt_secret

GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me"


def is_google_oauth_configured() -> bool:
    settings = get_settings()
    return bool(settings.google_client_id.strip() and settings.google_client_secret.strip())


def create_oauth_state(user_id: UUID) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "purpose": "gmail_oauth",
        "exp": int((now + timedelta(minutes=15)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def verify_oauth_state(state: str) -> UUID:
    settings = get_settings()
    try:
        payload = jwt.decode(state, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        if payload.get("purpose") != "gmail_oauth":
            raise ValueError("Invalid state purpose")
        return UUID(payload["sub"])
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired Google OAuth state.",
        ) from exc


def build_google_auth_url(user: User) -> str:
    settings = get_settings()
    if not is_google_oauth_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.",
        )
    params = urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": settings.google_redirect_uri,
            "response_type": "code",
            "scope": f"{GMAIL_READONLY_SCOPE} https://www.googleapis.com/auth/userinfo.email",
            "access_type": "offline",
            "prompt": "consent",
            "include_granted_scopes": "true",
            "state": create_oauth_state(user.id),
        }
    )
    return f"{GOOGLE_AUTH_URL}?{params}"


async def exchange_code_and_save_connection(
    db: AsyncSession, code: str, state: str
) -> GmailConnection:
    settings = get_settings()
    if not is_google_oauth_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured.",
        )
    user_id = verify_oauth_state(state)

    async with httpx.AsyncClient(timeout=20.0) as client:
        token_resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": settings.google_redirect_uri,
                "grant_type": "authorization_code",
            },
        )
        if token_resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to exchange Google authorization code.",
            )
        token_data = token_resp.json()
        access_token = token_data["access_token"]
        refresh_token = token_data.get("refresh_token")
        expires_in = int(token_data.get("expires_in", 3600))
        scope_str = token_data.get("scope", GMAIL_READONLY_SCOPE)

        profile_resp = await client.get(
            f"{GMAIL_API_BASE}/profile",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if profile_resp.status_code == 200:
            gmail_email = profile_resp.json().get("emailAddress", "")
        else:
            userinfo_resp = await client.get(
                "https://www.googleapis.com/oauth2/v2/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            gmail_email = userinfo_resp.json().get("email", "")

    if not gmail_email:
        user_res = await db.execute(select(User).where(User.id == user_id))
        user_row = user_res.scalar_one_or_none()
        gmail_email = user_row.email if user_row else "connected@gmail.com"

    expires_at = datetime.now(timezone.utc) + timedelta(seconds=expires_in)

    existing_res = await db.execute(
        select(GmailConnection).where(GmailConnection.user_id == user_id)
    )
    conn = existing_res.scalar_one_or_none()

    if conn:
        conn.gmail_email = gmail_email
        conn.encrypted_access_token = encrypt_secret(access_token)
        if refresh_token:
            conn.encrypted_refresh_token = encrypt_secret(refresh_token)
        conn.token_expires_at = expires_at
        conn.scopes = scope_str
        conn.auto_scan_enabled = True
    else:
        conn = GmailConnection(
            user_id=user_id,
            gmail_email=gmail_email,
            encrypted_access_token=encrypt_secret(access_token),
            encrypted_refresh_token=encrypt_secret(refresh_token) if refresh_token else None,
            token_expires_at=expires_at,
            scopes=scope_str,
            auto_scan_enabled=True,
        )
        db.add(conn)

    await db.commit()
    await db.refresh(conn)
    return conn


async def get_valid_access_token(db: AsyncSession, conn: GmailConnection) -> str:
    now = datetime.now(timezone.utc)
    if conn.token_expires_at and conn.token_expires_at > now + timedelta(minutes=2):
        return decrypt_secret(conn.encrypted_access_token)

    if not conn.encrypted_refresh_token:
        return decrypt_secret(conn.encrypted_access_token)

    settings = get_settings()
    refresh_token = decrypt_secret(conn.encrypted_refresh_token)
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
        )
        if resp.status_code != 200:
            raise RuntimeError("Failed to refresh Gmail OAuth token")
        data = resp.json()
        new_access_token = data["access_token"]
        expires_in = int(data.get("expires_in", 3600))
        conn.encrypted_access_token = encrypt_secret(new_access_token)
        conn.token_expires_at = now + timedelta(seconds=expires_in)
        await db.commit()
        return new_access_token


async def fetch_recent_gmail_messages(
    db: AsyncSession, conn: GmailConnection, max_results: int = 15
) -> list[dict[str, Any]]:
    access_token = await get_valid_access_token(db, conn)
    headers = {"Authorization": f"Bearer {access_token}"}

    async with httpx.AsyncClient(timeout=25.0) as client:
        list_resp = await client.get(
            f"{GMAIL_API_BASE}/messages",
            headers=headers,
            params={
                "maxResults": max_results,
                "q": "newer_than:14d -category:promotions -category:social",
            },
        )
        if list_resp.status_code != 200:
            raise RuntimeError(f"Gmail list messages failed: {list_resp.status_code}")

        message_refs = list_resp.json().get("messages", [])
        messages: list[dict[str, Any]] = []

        for ref in message_refs:
            msg_id = ref["id"]
            detail_resp = await client.get(
                f"{GMAIL_API_BASE}/messages/{msg_id}",
                headers=headers,
                params={"format": "metadata", "metadataHeaders": ["From", "Subject", "Date"]},
            )
            if detail_resp.status_code != 200:
                continue
            payload = detail_resp.json()
            hdrs = {
                h["name"].lower(): h["value"]
                for h in payload.get("payload", {}).get("headers", [])
            }
            date_raw = hdrs.get("date", "")
            try:
                received_at = parsedate_to_datetime(date_raw)
                if received_at.tzinfo is None:
                    received_at = received_at.replace(tzinfo=timezone.utc)
            except Exception:
                received_at = datetime.now(timezone.utc)

            messages.append(
                {
                    "id": msg_id,
                    "thread_id": payload.get("threadId"),
                    "sender_email": hdrs.get("from", "unknown@sender"),
                    "subject": hdrs.get("subject", "(No Subject)"),
                    "snippet": payload.get("snippet", ""),
                    "received_at": received_at,
                }
            )

    return messages


async def get_connection_status(db: AsyncSession, user: User) -> GmailConnectionOut:
    res = await db.execute(select(GmailConnection).where(GmailConnection.user_id == user.id))
    conn = res.scalar_one_or_none()
    if not conn:
        return GmailConnectionOut(connected=False, email=None, last_synced_at=None, auto_scan_enabled=False)
    return GmailConnectionOut(
        connected=True,
        email=conn.gmail_email,
        last_synced_at=conn.last_synced_at,
        auto_scan_enabled=conn.auto_scan_enabled,
    )


async def disconnect_gmail(db: AsyncSession, user: User) -> GmailConnectionOut:
    res = await db.execute(select(GmailConnection).where(GmailConnection.user_id == user.id))
    conn = res.scalar_one_or_none()
    if conn:
        await db.delete(conn)
        await db.commit()
    return GmailConnectionOut(connected=False, email=None, last_synced_at=None, auto_scan_enabled=False)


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
    await db.commit()
    await db.refresh(conn)
    return GmailConnectionOut(
        connected=True,
        email=conn.gmail_email,
        last_synced_at=conn.last_synced_at,
        auto_scan_enabled=conn.auto_scan_enabled,
    )
