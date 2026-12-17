from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.schemas.dashboard import InterviewOut
from app.schemas.interview import InterviewCreate, InterviewListOut, InterviewUpdate
from app.services import interview_service
from app.services.security import get_current_user

router = APIRouter(prefix="/interviews", tags=["interviews"])


@router.get("", response_model=InterviewListOut)
async def list_interviews(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await interview_service.list_interviews(db, current_user)


@router.post("", response_model=InterviewOut, status_code=status.HTTP_201_CREATED)
async def create_interview(
    payload: InterviewCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await interview_service.create_interview(db, current_user, payload)


@router.patch("/{interview_id}", response_model=InterviewOut)
async def update_interview(
    interview_id: UUID,
    payload: InterviewUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await interview_service.update_interview(db, current_user, interview_id, payload)


@router.get("/{interview_id}/calendar-url")
async def get_calendar_url(
    interview_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await interview_service.get_interview_calendar_url(db, current_user, interview_id)
