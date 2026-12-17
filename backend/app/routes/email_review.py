from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.schemas.email_review import EmailDetectionEditRequest, EmailDetectionOut
from app.services import email_review_service
from app.services.security import get_current_user

router = APIRouter(prefix="/email-detections", tags=["email-review"])


@router.get("", response_model=list[EmailDetectionOut])
async def list_detections(
    decision: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await email_review_service.list_email_detections(db, current_user, decision)


@router.post("/{detection_id}/confirm", response_model=EmailDetectionOut)
async def confirm_detection(
    detection_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await email_review_service.confirm_detection(db, current_user, detection_id)


@router.patch("/{detection_id}", response_model=EmailDetectionOut)
async def edit_detection(
    detection_id: UUID,
    payload: EmailDetectionEditRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await email_review_service.edit_detection(db, current_user, detection_id, payload)


@router.post("/{detection_id}/reject", response_model=EmailDetectionOut)
async def reject_detection(
    detection_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await email_review_service.reject_detection(db, current_user, detection_id)
