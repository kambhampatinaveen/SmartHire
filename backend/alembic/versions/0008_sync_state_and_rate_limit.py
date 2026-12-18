"""Separate Gmail sync state per account and persist Groq rate limit cooldowns

Revision ID: 0008_sync_state_and_rate_limit
Revises: 0007_rfc822_message_id
Create Date: 2026-12-18 21:45:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0008_sync_state_and_rate_limit"
down_revision: Union[str, Sequence[str], None] = "0007_rfc822_message_id"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "gmail_sync_states",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("gmail_email", sa.String(length=255), nullable=False),
        sa.Column("google_account_id", sa.String(length=128), nullable=True),
        sa.Column(
            "connection_status",
            sa.String(length=24),
            nullable=False,
            server_default="connected",
        ),
        sa.Column(
            "auto_scan_enabled",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
        sa.Column("privacy_consented_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("history_id", sa.String(length=64), nullable=True),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "backfill_status",
            sa.String(length=24),
            nullable=False,
            server_default="not_started",
        ),
        sa.Column("backfill_page_token", sa.String(length=255), nullable=True),
        sa.Column(
            "backfill_total_estimate",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "backfill_scanned_count",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        sa.Column(
            "backfill_found_count",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        sa.Column("backfill_started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("backfill_completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("backfill_last_heartbeat", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rate_limit_reset_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error_code", sa.String(length=64), nullable=True),
        sa.Column("last_connected_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "gmail_email", name="uq_user_gmail_account_sync"),
    )
    op.create_index("ix_gmail_sync_states_user_id", "gmail_sync_states", ["user_id"])
    op.create_index(
        "ix_gmail_sync_user_google_id",
        "gmail_sync_states",
        ["user_id", "google_account_id"],
    )

    op.add_column(
        "gmail_connections",
        sa.Column("google_account_id", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("rate_limit_reset_at", sa.DateTime(timezone=True), nullable=True),
    )

    # Seed gmail_sync_states from any active gmail_connections rows
    op.execute(
        """
        INSERT INTO gmail_sync_states (
            id, user_id, gmail_email, google_account_id, connection_status,
            auto_scan_enabled, privacy_consented_at, history_id, last_synced_at,
            backfill_status, backfill_page_token, backfill_total_estimate,
            backfill_scanned_count, backfill_found_count, backfill_started_at,
            backfill_completed_at, backfill_last_heartbeat, rate_limit_reset_at,
            last_error_code, last_connected_at, created_at, updated_at
        )
        SELECT
            id, user_id, lower(gmail_email), google_account_id, connection_status,
            auto_scan_enabled, privacy_consented_at, history_id, last_synced_at,
            backfill_status, backfill_page_token, backfill_total_estimate,
            backfill_scanned_count, backfill_found_count, backfill_started_at,
            backfill_completed_at, backfill_last_heartbeat, rate_limit_reset_at,
            last_error_code, updated_at, created_at, updated_at
        FROM gmail_connections
        ON CONFLICT (user_id, gmail_email) DO NOTHING
        """
    )

    op.add_column(
        "processed_emails",
        sa.Column(
            "gmail_account_email",
            sa.String(length=255),
            nullable=False,
            server_default="",
        ),
    )
    op.execute(
        """
        UPDATE processed_emails pe
        SET gmail_account_email = lower(gc.gmail_email)
        FROM gmail_connections gc
        WHERE pe.user_id = gc.user_id AND pe.gmail_account_email = ''
        """
    )
    op.drop_constraint("uq_user_gmail_message", "processed_emails", type_="unique")
    op.create_unique_constraint(
        "uq_user_gmail_acct_msg",
        "processed_emails",
        ["user_id", "gmail_account_email", "gmail_message_id"],
    )

    for tbl in ("email_detections", "applications", "job_openings", "notifications"):
        op.add_column(tbl, sa.Column("gmail_account_email", sa.String(length=255), nullable=True))


def downgrade() -> None:
    for tbl in ("notifications", "job_openings", "applications", "email_detections"):
        op.drop_column(tbl, "gmail_account_email")

    op.drop_constraint("uq_user_gmail_acct_msg", "processed_emails", type_="unique")
    op.create_unique_constraint(
        "uq_user_gmail_message",
        "processed_emails",
        ["user_id", "gmail_message_id"],
    )
    op.drop_column("processed_emails", "gmail_account_email")

    op.drop_column("gmail_connections", "rate_limit_reset_at")
    op.drop_column("gmail_connections", "google_account_id")

    op.drop_index("ix_gmail_sync_user_google_id", table_name="gmail_sync_states")
    op.drop_index("ix_gmail_sync_states_user_id", table_name="gmail_sync_states")
    op.drop_table("gmail_sync_states")
