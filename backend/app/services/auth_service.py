import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest, UserOut
from app.services.security import create_access_token, hash_password, verify_password

logger = logging.getLogger(__name__)

GOOGLE_LOGIN_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
GOOGLE_LOGIN_SCOPES = "openid email profile"


def _compute_initials(full_name: str) -> str:
    parts = [p[0].upper() for p in full_name.strip().split() if p][:2]
    return "".join(parts) or "SH"


def is_google_login_configured() -> bool:
    settings = get_settings()
    return bool(settings.google_client_id.strip() and settings.google_client_secret.strip())


def create_google_login_state() -> tuple[str, str]:
    settings = get_settings()
    nonce = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    payload = {
        "purpose": "google_login",
        "nonce": nonce,
        "exp": int((now + timedelta(minutes=10)).timestamp()),
    }
    signed_state = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return signed_state, nonce


def build_google_login_url(signed_state: str) -> str:
    settings = get_settings()
    params = urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": settings.google_auth_redirect_uri,
            "response_type": "code",
            "scope": GOOGLE_LOGIN_SCOPES,
            "state": signed_state,
            "prompt": "select_account",
        }
    )
    return f"{GOOGLE_LOGIN_AUTH_URL}?{params}"


def verify_google_login_state(state: str, cookie_nonce: str | None) -> None:
    settings = get_settings()
    if not cookie_nonce:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing OAuth state cookie.",
        )
    try:
        payload = jwt.decode(state, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        if payload.get("purpose") != "google_login":
            raise ValueError("Invalid state purpose")
        token_nonce = payload.get("nonce", "")
        if not token_nonce or not hmac.compare_digest(token_nonce, cookie_nonce):
            raise ValueError("State nonce mismatch")
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="google_state_invalid",
        ) from exc


async def exchange_google_login_code(code: str) -> dict:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=20.0) as client:
        token_resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": settings.google_auth_redirect_uri,
                "grant_type": "authorization_code",
            },
        )
        if token_resp.status_code != 200:
            logger.error(
                "Google token exchange failed (%s): %s",
                token_resp.status_code,
                token_resp.text,
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="google_token_exchange_failed",
            )
        token_data = token_resp.json()
        access_token = token_data.get("access_token")
        if not access_token:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Google did not return an access token.",
            )

        userinfo_resp = await client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if userinfo_resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to fetch Google profile information.",
            )
        return userinfo_resp.json()


async def authenticate_with_google_profile(
    db: AsyncSession, profile: dict
) -> tuple[UserOut, str]:
    sub = str(profile.get("sub", "")).strip()
    email = str(profile.get("email", "")).strip().lower()
    google_email_verified = bool(profile.get("email_verified", False))
    full_name = str(profile.get("name", "")).strip() or (email.split("@")[0] if email else "SmartHire User")

    if not sub or not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account did not provide required identity fields.",
        )

    # 1. Existing user already linked with this Google sub
    res_sub = await db.execute(select(User).where(User.google_sub == sub))
    user = res_sub.scalar_one_or_none()
    if user:
        token = create_access_token(user.id)
        return UserOut.model_validate(user), token

    # 2. Existing user with matching email: link ONLY when email ownership is verified on BOTH sides
    res_email = await db.execute(select(User).where(User.email == email))
    existing = res_email.scalar_one_or_none()
    if existing:
        if not (google_email_verified and existing.email_verified):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="account_link_requires_verification",
            )
        existing.google_sub = sub
        await db.commit()
        await db.refresh(existing)
        token = create_access_token(existing.id)
        return UserOut.model_validate(existing), token

    # 3. First Google login: require verified email from Google and create user
    if not google_email_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="google_email_not_verified",
        )

    created = User(
        full_name=full_name[:120],
        email=email,
        hashed_password=None,
        google_sub=sub,
        email_verified=True,
        university_or_title="Job Seeker",
        target_role="Software Engineer",
        location="United States",
        avatar_initials=_compute_initials(full_name),
    )
    db.add(created)
    await db.commit()
    await db.refresh(created)

    token = create_access_token(created.id)
    return UserOut.model_validate(created), token


async def register_user(db: AsyncSession, payload: RegisterRequest) -> tuple[UserOut, str]:
    normalized_email = payload.email.strip().lower()
    existing = await db.execute(select(User).where(User.email == normalized_email))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        hashed_password=hash_password(payload.password),
        email_verified=False,
        university_or_title=(payload.university_or_title or "Job Seeker").strip() or "Job Seeker",
        target_role=(payload.target_role or "Software Engineer").strip() or "Software Engineer",
        location="United States",
        avatar_initials=_compute_initials(payload.full_name),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user.id)
    return UserOut.model_validate(user), token


async def login_user(db: AsyncSession, payload: LoginRequest) -> tuple[UserOut, str]:
    normalized_email = payload.email.strip().lower()
    result = await db.execute(select(User).where(User.email == normalized_email))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.hashed_password:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This account uses Google Sign-In. Please click Continue with Google.",
        )
    if not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    token = create_access_token(user.id)
    return UserOut.model_validate(user), token
