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
    gmail_account_email: str | None = None,
    gmail_message_id: str | None = None,
    gmail_thread_id: str | None = None,
    rfc822_message_id: str | None = None,
    gmail_thread_verified: bool = False,
    commit: bool = True,
    publish: bool = True,
) -> NotificationOut:
    item = Notification(
        user_id=user_id,
        title=title,
        message=message,
        category=category,
        read=False,
        link_to=link_to,
        gmail_account_email=gmail_account_email,
        gmail_message_id=gmail_message_id,
        gmail_thread_id=gmail_thread_id,
        rfc822_message_id=rfc822_message_id,
        gmail_thread_verified=gmail_thread_verified,
    )
    db.add(item)
    if commit:
        await db.commit()
        await db.refresh(item)
    else:
        await db.flush()

    out = NotificationOut.model_validate(item)
    if commit and publish:
        await publish_notification_event(user_id, out.model_dump(by_alias=True, mode="json"))
    elif publish and not commit:
        await publish_notification_event(user_id, out.model_dump(by_alias=True, mode="json"))
    return out


async def publish_notifications(events: list[tuple[UUID, NotificationOut]]) -> None:
    """Publish committed notifications over WebSocket/Redis without pre-commit race."""
    for user_id, out in events:
        await publish_notification_event(user_id, out.model_dump(by_alias=True, mode="json"))
