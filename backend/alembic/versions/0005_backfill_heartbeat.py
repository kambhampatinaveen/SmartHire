"""Add backfill_last_heartbeat column and normalize backfill_status values

Revision ID: 0005_backfill_heartbeat
Revises: 0004_job_openings_backfill
Create Date: 2026-12-18 18:40:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005_backfill_heartbeat"
down_revision: Union[str, Sequence[str], None] = "0004_job_openings_backfill"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "gmail_connections",
        sa.Column("backfill_last_heartbeat", sa.DateTime(timezone=True), nullable=True),
    )
    op.execute(
        "UPDATE gmail_connections SET backfill_status = 'not_started' WHERE backfill_status = 'idle'"
    )
    op.execute(
        "UPDATE gmail_connections SET backfill_status = 'failed', last_error_code = COALESCE(last_error_code, 'GroqRateLimit429') WHERE backfill_status = 'paused_rate_limit'"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE gmail_connections SET backfill_status = 'idle' WHERE backfill_status = 'not_started'"
    )
    op.drop_column("gmail_connections", "backfill_last_heartbeat")
