import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.user import utc_now


class GmailSyncState(Base):
    """Per-(user_id, gmail_email) persistent sync cursor and backfill progress, independent of OAuth tokens."""

    __tablename__ = "gmail_sync_states"
    __table_args__ = (
        UniqueConstraint("user_id", "gmail_email", name="uq_user_gmail_account_sync"),
        Index("ix_gmail_sync_user_google_id", "user_id", "google_account_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    gmail_email: Mapped[str] = mapped_column(String(255), nullable=False)
    google_account_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    connection_status: Mapped[str] = mapped_column(String(24), default="connected", nullable=False)
    auto_scan_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    privacy_consented_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    history_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    backfill_status: Mapped[str] = mapped_column(String(24), default="not_started", nullable=False)
    backfill_page_token: Mapped[str | None] = mapped_column(String(255), nullable=True)
    backfill_total_estimate: Mapped[int] = mapped_column(default=0, nullable=False)
    backfill_scanned_count: Mapped[int] = mapped_column(default=0, nullable=False)
    backfill_found_count: Mapped[int] = mapped_column(default=0, nullable=False)
    backfill_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    backfill_completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    backfill_last_heartbeat: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    rate_limit_reset_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_error_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_connected_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    user = relationship("User", back_populates="gmail_sync_states")
