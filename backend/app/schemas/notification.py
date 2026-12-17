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


class NotificationUpdate(CamelModel):
    read: Optional[bool] = None


class UnreadCountOut(CamelModel):
    count: int
