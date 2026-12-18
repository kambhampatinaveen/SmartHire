import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str | None] = mapped_column(String(255), nullable=True)
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    university_or_title: Mapped[str] = mapped_column(String(120), default="Job Seeker", nullable=False)
    target_role: Mapped[str] = mapped_column(String(120), default="Software Engineer", nullable=False)
    location: Mapped[str] = mapped_column(String(120), default="United States", nullable=False)
    avatar_initials: Mapped[str] = mapped_column(String(8), default="SH", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    applications = relationship("Application", back_populates="user", cascade="all, delete-orphan")
    interviews = relationship("Interview", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    activities = relationship("ActivityLog", back_populates="user", cascade="all, delete-orphan")
    gmail_connection = relationship(
        "GmailConnection", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    gmail_sync_states = relationship(
        "GmailSyncState", back_populates="user", cascade="all, delete-orphan"
    )
    processed_emails = relationship("ProcessedEmail", back_populates="user", cascade="all, delete-orphan")
    email_detections = relationship("EmailDetection", back_populates="user", cascade="all, delete-orphan")
    job_openings = relationship("JobOpening", back_populates="user", cascade="all, delete-orphan")
