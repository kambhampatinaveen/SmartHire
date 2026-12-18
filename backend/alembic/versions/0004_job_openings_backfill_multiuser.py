"""Job openings table, Gmail backfill & reconnect state, cost tracking, and composite indexes

Revision ID: 0004_job_openings_backfill
Revises: 0003_phase3_phase4_agents
Create Date: 2026-12-18 16:20:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004_job_openings_backfill"
down_revision: Union[str, Sequence[str], None] = "0003_phase3_phase4_agents"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "gmail_connections",
        sa.Column(
            "connection_status",
            sa.String(length=24),
            nullable=False,
            server_default="connected",
        ),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("privacy_consented_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "gmail_connections",
        sa.Column(
            "backfill_status",
            sa.String(length=24),
            nullable=False,
            server_default="idle",
        ),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("backfill_page_token", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("backfill_total_estimate", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("backfill_scanned_count", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("backfill_found_count", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("backfill_started_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("backfill_completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("last_error_code", sa.String(length=64), nullable=True),
    )

    op.add_column(
        "agent_runs",
        sa.Column("groq_calls", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "agent_runs",
        sa.Column("tokens_used", sa.Integer(), nullable=False, server_default="0"),
    )

    op.create_table(
        "job_openings",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "processed_email_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("processed_emails.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("source", sa.String(length=32), nullable=False, server_default="other"),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("company", sa.String(length=140), nullable=False),
        sa.Column("location", sa.String(length=140), nullable=True),
        sa.Column("apply_url", sa.String(length=1000), nullable=False),
        sa.Column("posted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confidence_score", sa.Float(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="new"),
        sa.Column(
            "application_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("applications.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("dedup_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "dedup_hash", name="uq_user_job_opening_dedup"),
    )
    op.create_index("ix_job_openings_user_id", "job_openings", ["user_id"])
    op.create_index("ix_job_openings_status", "job_openings", ["status"])
    op.create_index("ix_job_openings_created_at", "job_openings", ["created_at"])
    op.create_index(
        "ix_job_openings_user_status_created",
        "job_openings",
        ["user_id", "status", "created_at"],
    )
    op.create_index("ix_job_openings_user_source", "job_openings", ["user_id", "source"])

    op.create_index(
        "ix_applications_user_status_updated",
        "applications",
        ["user_id", "status", "updated_at"],
    )
    op.create_index(
        "ix_processed_emails_user_processed_at",
        "processed_emails",
        ["user_id", "processed_at"],
    )
    op.create_index(
        "ix_email_detections_user_decision_received",
        "email_detections",
        ["user_id", "decision", "received_at"],
    )
    op.create_index(
        "ix_notifications_user_read_created",
        "notifications",
        ["user_id", "read", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_notifications_user_read_created", table_name="notifications")
    op.drop_index("ix_email_detections_user_decision_received", table_name="email_detections")
    op.drop_index("ix_processed_emails_user_processed_at", table_name="processed_emails")
    op.drop_index("ix_applications_user_status_updated", table_name="applications")

    op.drop_index("ix_job_openings_user_source", table_name="job_openings")
    op.drop_index("ix_job_openings_user_status_created", table_name="job_openings")
    op.drop_index("ix_job_openings_created_at", table_name="job_openings")
    op.drop_index("ix_job_openings_status", table_name="job_openings")
    op.drop_index("ix_job_openings_user_id", table_name="job_openings")
    op.drop_table("job_openings")

    op.drop_column("agent_runs", "tokens_used")
    op.drop_column("agent_runs", "groq_calls")

    op.drop_column("gmail_connections", "last_error_code")
    op.drop_column("gmail_connections", "backfill_completed_at")
    op.drop_column("gmail_connections", "backfill_started_at")
    op.drop_column("gmail_connections", "backfill_found_count")
    op.drop_column("gmail_connections", "backfill_scanned_count")
    op.drop_column("gmail_connections", "backfill_total_estimate")
    op.drop_column("gmail_connections", "backfill_page_token")
    op.drop_column("gmail_connections", "backfill_status")
    op.drop_column("gmail_connections", "privacy_consented_at")
    op.drop_column("gmail_connections", "connection_status")
