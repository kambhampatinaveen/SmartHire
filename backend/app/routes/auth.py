import logging

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.models.user import User
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserOut
from app.services import auth_service
from app.services.rate_limiter import enforce_rate_limit
from app.services.security import clear_session_cookie, get_current_user, set_session_cookie

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return fwd or (request.client.host if request.client else "unknown")


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit(
        f"auth:register:{_client_ip(request)}",
        max_requests=10,
        window_seconds=60,
        detail="Too many registration attempts. Please try again in a minute.",
    )
    user, token = await auth_service.register_user(db, payload)
    set_session_cookie(response, token)
    return AuthResponse(user=user)


@router.post("/login", response_model=AuthResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    ip = _client_ip(request)
    await enforce_rate_limit(
        f"auth:login:{ip}:{payload.email.strip().lower()}",
        max_requests=10,
        window_seconds=60,
        detail="Too many login attempts. Please wait a minute and try again.",
    )
    user, token = await auth_service.login_user(db, payload)
    set_session_cookie(response, token)
    return AuthResponse(user=user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(response: Response):
    clear_session_cookie(response)
    return None


@router.get("/me", response_model=UserOut)
async def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.get("/google/login")
async def google_login():
    settings = get_settings()
    if not auth_service.is_google_login_configured():
        return RedirectResponse(
            url=f"{settings.frontend_url}/login?error=google_not_configured",
            status_code=status.HTTP_302_FOUND,
        )

    signed_state, nonce = auth_service.create_google_login_state()
    auth_url = auth_service.build_google_login_url(signed_state)
    redirect = RedirectResponse(url=auth_url, status_code=status.HTTP_302_FOUND)
    is_prod = settings.environment.lower() != "development"
    redirect.set_cookie(
        key=settings.oauth_state_cookie_name,
        value=nonce,
        httponly=True,
        secure=is_prod,
        samesite="lax",
        max_age=600,
        path="/",
    )
    return redirect


@router.get("/google/callback")
async def google_callback(
    request: Request,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    is_prod = settings.environment.lower() != "development"

    def _error_redirect(reason: str) -> RedirectResponse:
        resp = RedirectResponse(
            url=f"{settings.frontend_url}/login?error={reason}",
            status_code=status.HTTP_302_FOUND,
        )
        resp.delete_cookie(
            key=settings.oauth_state_cookie_name,
            path="/",
            httponly=True,
            secure=is_prod,
            samesite="lax",
        )
        return resp

    if error or not code or not state:
        return _error_redirect(
            "google_cancelled" if error == "access_denied" else "google_auth_failed"
        )

    if not auth_service.is_google_login_configured():
        return _error_redirect("google_not_configured")

    cookie_nonce = request.cookies.get(settings.oauth_state_cookie_name)
    try:
        auth_service.verify_google_login_state(state, cookie_nonce)
        profile = await auth_service.exchange_google_login_code(code)
        _user, token = await auth_service.authenticate_with_google_profile(db, profile)
    except HTTPException as exc:
        logger.warning("Google OAuth callback HTTP error: %s", exc.detail)
        if exc.detail in (
            "account_link_requires_verification",
            "google_email_not_verified",
            "google_state_invalid",
            "google_token_exchange_failed",
        ):
            return _error_redirect(str(exc.detail))
        return _error_redirect("google_auth_failed")
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Google OAuth callback failed due to database/network error: %s", exc)
        return _error_redirect("database_unavailable")
    except Exception as exc:
        logger.exception("Unexpected error during Google OAuth callback: %s", exc)
        return _error_redirect("google_auth_failed")

    redirect = RedirectResponse(
        url=f"{settings.frontend_url}/dashboard",
        status_code=status.HTTP_302_FOUND,
    )
    redirect.delete_cookie(
        key=settings.oauth_state_cookie_name,
        path="/",
        httponly=True,
        secure=is_prod,
        samesite="lax",
    )
    set_session_cookie(redirect, token)
    return redirect
