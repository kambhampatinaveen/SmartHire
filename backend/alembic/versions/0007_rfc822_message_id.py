"""Add rfc822_message_id and gmail_thread_verified columns for reliable Gmail deep links

Revision ID: 0007_rfc822_message_id
Revises: 0006_gmail_message_thread_ids
Create Date: 2026-12-18 20:15:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0007_rfc822_message_id"
down_revision: Union[str, Sequence[str], None] = "0006_gmail_message_thread_ids"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = (
    "processed_emails",
    "applications",
    "email_detections",
    "job_openings",
    "interviews",
    "notifications",
)


def upgrade() -> None:
    for table in TABLES:
        op.add_column(table, sa.Column("rfc822_message_id", sa.String(length=255), nullable=True))
        op.add_column(
            table,
            sa.Column(
                "gmail_thread_verified",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("false"),
            ),
        )


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_column(table, "gmail_thread_verified")
        op.drop_column(table, "rfc822_message_id")
