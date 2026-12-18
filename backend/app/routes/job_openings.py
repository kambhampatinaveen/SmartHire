from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.schemas.job_opening import JobOpeningActionRequest, JobOpeningOut
from app.services import job_opening_service
from app.services.security import get_current_user

router = APIRouter(prefix="/job-openings", tags=["job-openings"])


@router.get("", response_model=list[JobOpeningOut])
async def list_job_openings_endpoint(
    source: str | None = Query(default=None),
    status: str | None = Query(default=None),
    search: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await job_opening_service.list_job_openings(
        db,
        current_user,
        source=source,
        status_filter=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.patch("/{opening_id}", response_model=JobOpeningOut)
async def update_job_opening_endpoint(
    opening_id: UUID,
    payload: JobOpeningActionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await job_opening_service.update_job_opening_status(
        db, current_user, opening_id, payload.status
    )


@router.post("/{opening_id}/mark-applied", response_model=JobOpeningOut)
async def mark_job_opening_applied_endpoint(
    opening_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await job_opening_service.mark_job_opening_applied(db, current_user, opening_id)
