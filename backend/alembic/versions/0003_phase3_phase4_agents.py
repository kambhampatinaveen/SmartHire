"""Phase 3 and Phase 4 schema updates: application source, gmail history_id, agent_runs, privacy cleanup

Revision ID: 0003_phase3_phase4_agents
Revises: 0002_google_oauth_login
Create Date: 2026-12-18 12:15:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0003_phase3_phase4_agents"
down_revision: Union[str, Sequence[str], None] = "0002_google_oauth_login"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "applications",
        sa.Column("source", sa.String(length=24), nullable=False, server_default="manual"),
    )
    op.add_column(
        "gmail_connections",
        sa.Column("history_id", sa.String(length=64), nullable=True),
    )

    op.alter_column("processed_emails", "sender_email", existing_type=sa.String(length=255), nullable=True)
    op.alter_column("processed_emails", "subject", existing_type=sa.String(length=500), nullable=True)
    op.alter_column("processed_emails", "snippet", existing_type=sa.Text(), nullable=True)
    op.alter_column(
        "processed_emails",
        "received_at",
        existing_type=sa.DateTime(timezone=True),
        nullable=True,
    )

    op.create_table(
        "agent_runs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("agent_name", sa.String(length=64), nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("emails_processed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("detections_created", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_summary", sa.Text(), nullable=True),
    )
    op.create_index("ix_agent_runs_agent_name", "agent_runs", ["agent_name"], unique=False)
    op.create_index("ix_agent_runs_user_id", "agent_runs", ["user_id"], unique=False)
    op.create_index("ix_agent_runs_started_at", "agent_runs", ["started_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_agent_runs_started_at", table_name="agent_runs")
    op.drop_index("ix_agent_runs_user_id", table_name="agent_runs")
    op.drop_index("ix_agent_runs_agent_name", table_name="agent_runs")
    op.drop_table("agent_runs")

    op.alter_column(
        "processed_emails",
        "received_at",
        existing_type=sa.DateTime(timezone=True),
        nullable=False,
    )
    op.alter_column("processed_emails", "snippet", existing_type=sa.Text(), nullable=False)
    op.alter_column("processed_emails", "subject", existing_type=sa.String(length=500), nullable=False)
    op.alter_column("processed_emails", "sender_email", existing_type=sa.String(length=255), nullable=False)

    op.drop_column("gmail_connections", "history_id")
    op.drop_column("applications", "source")
