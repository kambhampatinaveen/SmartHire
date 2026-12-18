from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.schemas.auth import UserOut
from app.schemas.settings import DataDeletionOut, ProfileUpdateRequest, SettingsOut
from app.services import settings_service
from app.services.security import get_current_user

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=SettingsOut)
async def get_settings_endpoint(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await settings_service.get_settings_data(db, current_user)


@router.patch("/profile", response_model=UserOut)
async def update_profile_endpoint(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await settings_service.update_profile(db, current_user, payload)


@router.delete("/my-data", response_model=DataDeletionOut)
async def delete_my_data_endpoint(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await settings_service.delete_user_synced_data(db, current_user)
