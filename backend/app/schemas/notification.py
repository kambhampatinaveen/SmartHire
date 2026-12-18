from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from app.schemas.common import CamelModel


class NotificationOut(CamelModel):
    id: UUID
    title: str
    message: str
    category: Literal["interview", "ai_update", "reminder", "system"]
    read: bool
    created_at: datetime
    link_to: Optional[str] = None
    gmail_message_id: Optional[str] = None
    gmail_thread_id: Optional[str] = None
    rfc822_message_id: Optional[str] = None
    gmail_thread_verified: bool = False


class NotificationUpdate(CamelModel):
    read: Optional[bool] = None


class UnreadCountOut(CamelModel):
    count: int
