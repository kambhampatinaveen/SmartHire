import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.user import utc_now


class Application(Base):
    __tablename__ = "applications"
    __table_args__ = (
        Index("ix_applications_user_status_updated", "user_id", "status", "updated_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    company: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(160), nullable=False)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    work_mode: Mapped[str] = mapped_column(String(24), default="Hybrid", nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="Applied", index=True, nullable=False)
    source: Mapped[str] = mapped_column(String(24), default="manual", nullable=False)
    applied_date: Mapped[date] = mapped_column(Date, nullable=False)
    salary_range: Mapped[str | None] = mapped_column(String(80), nullable=True)
    job_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    recruiter_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    recruiter_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gmail_account_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gmail_message_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gmail_thread_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    rfc822_message_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gmail_thread_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    user = relationship("User", back_populates="applications")
    timeline_events = relationship(
        "ApplicationTimelineEvent",
        back_populates="application",
        cascade="all, delete-orphan",
        order_by="ApplicationTimelineEvent.occurred_at.desc()",
    )
    interviews = relationship(
        "Interview", back_populates="application", cascade="all, delete-orphan"
    )
    email_detections = relationship("EmailDetection", back_populates="application")


class ApplicationTimelineEvent(Base):
    __tablename__ = "application_timeline_events"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("applications.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    source: Mapped[str] = mapped_column(String(24), default="manual", nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    application = relationship("Application", back_populates="timeline_events")
