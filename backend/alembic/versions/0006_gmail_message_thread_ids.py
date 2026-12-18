"""Add gmail_message_id and gmail_thread_id to applications, detections, openings, interviews, notifications

Revision ID: 0006_gmail_message_thread_ids
Revises: 0005_backfill_heartbeat
Create Date: 2026-12-18 19:10:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0006_gmail_message_thread_ids"
down_revision: Union[str, Sequence[str], None] = "0005_backfill_heartbeat"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = (
    "applications",
    "email_detections",
    "job_openings",
    "interviews",
    "notifications",
)


def upgrade() -> None:
    for table in TABLES:
        op.add_column(table, sa.Column("gmail_message_id", sa.String(length=255), nullable=True))
        op.add_column(table, sa.Column("gmail_thread_id", sa.String(length=255), nullable=True))

    # Populate email_detections and job_openings directly from processed_emails
    op.execute(
        """
        UPDATE email_detections ed
        SET gmail_message_id = pe.gmail_message_id,
            gmail_thread_id = pe.gmail_thread_id
        FROM processed_emails pe
        WHERE ed.processed_email_id = pe.id
        """
    )
    op.execute(
        """
        UPDATE job_openings jo
        SET gmail_message_id = pe.gmail_message_id,
            gmail_thread_id = pe.gmail_thread_id
        FROM processed_emails pe
        WHERE jo.processed_email_id = pe.id
        """
    )
    # Populate applications using the latest confirmed/edited email detection (fallback to any detection)
    op.execute(
        """
        UPDATE applications a
        SET gmail_message_id = sub.gmail_message_id,
            gmail_thread_id = sub.gmail_thread_id
        FROM (
            SELECT DISTINCT ON (application_id)
                application_id,
                gmail_message_id,
                gmail_thread_id
            FROM email_detections
            WHERE application_id IS NOT NULL
              AND gmail_thread_id IS NOT NULL
            ORDER BY
                application_id,
                CASE WHEN decision IN ('confirmed', 'edited') THEN 0 ELSE 1 END,
                received_at DESC
        ) sub
        WHERE a.id = sub.application_id
        """
    )
    # Populate interviews from their parent application
    op.execute(
        """
        UPDATE interviews i
        SET gmail_message_id = a.gmail_message_id,
            gmail_thread_id = a.gmail_thread_id
        FROM applications a
        WHERE i.application_id = a.id
          AND a.gmail_thread_id IS NOT NULL
        """
    )
    # Populate notifications linked to /applications/<uuid>
    op.execute(
        """
        UPDATE notifications n
        SET gmail_message_id = a.gmail_message_id,
            gmail_thread_id = a.gmail_thread_id
        FROM applications a
        WHERE n.link_to = ('/applications/' || a.id::text)
          AND a.gmail_thread_id IS NOT NULL
        """
    )


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_column(table, "gmail_thread_id")
        op.drop_column(table, "gmail_message_id")
