from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.notification import Notification
from app.models.user import User
from app.schemas.notification import NotificationOut
from app.services.ws_manager import publish_notification_event


async def list_notifications(
    db: AsyncSession, user: User, filter_by: str = "all"
) -> list[NotificationOut]:
    stmt = select(Notification).where(Notification.user_id == user.id)
    if filter_by == "unread":
        stmt = stmt.where(Notification.read.is_(False))
    elif filter_by == "read":
        stmt = stmt.where(Notification.read.is_(True))
    stmt = stmt.order_by(Notification.created_at.desc())

    result = await db.execute(stmt)
    return [NotificationOut.model_validate(n) for n in result.scalars().all()]


async def get_unread_count(db: AsyncSession, user: User) -> int:
    result = await db.execute(
        select(func.count(Notification.id)).where(
            Notification.user_id == user.id,
            Notification.read.is_(False),
        )
    )
    return result.scalar_one() or 0


async def toggle_notification_read(
    db: AsyncSession, user: User, notification_id: UUID, read: bool | None = None
) -> NotificationOut:
    result = await db.execute(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == user.id,
        )
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")

    item.read = (not item.read) if read is None else read
    await db.commit()
    await db.refresh(item)
    return NotificationOut.model_validate(item)


async def mark_all_read(db: AsyncSession, user: User) -> None:
    await db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read.is_(False))
        .values(read=True)
    )
    await db.commit()


async def create_notification(
    db: AsyncSession,
    user_id: UUID,
    title: str,
    message: str,
    category: str = "system",
    link_to: str | None = None,
    commit: bool = True,
) -> NotificationOut:
    item = Notification(
        user_id=user_id,
        title=title,
        message=message,
        category=category,
        read=False,
        link_to=link_to,
    )
    db.add(item)
    if commit:
        await db.commit()
        await db.refresh(item)
    else:
        await db.flush()

    out = NotificationOut.model_validate(item)
    await publish_notification_event(user_id, out.model_dump(by_alias=True, mode="json"))
    return out
