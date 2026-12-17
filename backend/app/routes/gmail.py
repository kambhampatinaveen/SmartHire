from fastapi import APIRouter, Depends, Query
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.automation.email_sync import sync_user_gmail_by_id
from app.config import get_settings
from app.database import get_db
from app.models.user import User
from app.schemas.settings import GmailAuthUrlOut, GmailConnectionOut, GmailPreferencesUpdate
from app.services import gmail_service
from app.services.security import get_current_user

router = APIRouter(prefix="/integrations/gmail", tags=["gmail"])


@router.get("/auth-url", response_model=GmailAuthUrlOut)
async def get_gmail_auth_url(current_user: User = Depends(get_current_user)):
    configured = gmail_service.is_google_oauth_configured()
    auth_url = gmail_service.build_google_auth_url(current_user)
    return GmailAuthUrlOut(auth_url=auth_url, configured=configured)


@router.get("/callback")
async def gmail_oauth_callback(
    code: str = Query(...),
    state: str = Query(...),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    await gmail_service.exchange_code_and_save_connection(db, code, state)
    return RedirectResponse(url=f"{settings.frontend_url}/settings?gmail=connected")


@router.delete("", response_model=GmailConnectionOut)
async def disconnect_gmail(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await gmail_service.disconnect_gmail(db, current_user)


@router.post("/sync")
async def sync_gmail_now(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    summary = await sync_user_gmail_by_id(db, current_user.id)
    conn_status = await gmail_service.get_connection_status(db, current_user)
    return {
        "connection": conn_status.model_dump(by_alias=True, mode="json"),
        "sync": summary,
    }


@router.patch("/preferences", response_model=GmailConnectionOut)
async def update_gmail_preferences(
    payload: GmailPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await gmail_service.update_gmail_preferences(
        db, current_user, payload.auto_scan_enabled
    )
