from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.email import ProcessedEmail
from app.models.gmail_connection import GmailConnection
from app.services.gmail_service import fetch_recent_gmail_messages


async def filter_unprocessed_messages(
    db: AsyncSession,
    user_id,
    messages: list[dict[str, Any]],
    gmail_account_email: str | None = None,
) -> tuple[list[dict[str, Any]], int]:
    """Filter out messages whose gmail_message_id already exists in processed_emails (O(page) IN lookup)."""
    msg_ids = [m["id"] for m in messages if m.get("id")]
    if not msg_ids:
        return [], 0

    acct = (gmail_account_email or "").strip().lower()
    acct_candidates = [acct, ""] if acct else [""]
    existing_ids_res = await db.execute(
        select(ProcessedEmail.gmail_message_id).where(
            ProcessedEmail.user_id == user_id,
            ProcessedEmail.gmail_account_email.in_(acct_candidates),
            ProcessedEmail.gmail_message_id.in_(msg_ids),
        )
    )
    already_processed = set(existing_ids_res.scalars().all())

    fresh: list[dict[str, Any]] = []
    skipped = 0
    for msg in messages:
        if msg["id"] in already_processed:
            skipped += 1
            continue
        already_processed.add(msg["id"])
        if acct:
            msg.setdefault("gmail_account_email", acct)
        fresh.append(msg)
    return fresh, skipped


async def fetch_unprocessed_emails(
    db: AsyncSession,
    conn: GmailConnection,
    max_results: int = 20,
    *,
    force_query_fallback: bool = False,
) -> tuple[list[dict[str, Any]], int, str | None]:
    """Fetch recent Gmail messages and filter out IDs already present in processed_emails."""
    messages, new_history_id = await fetch_recent_gmail_messages(
        db,
        conn,
        max_results=max_results,
        force_query_fallback=force_query_fallback,
    )
    fresh, skipped = await filter_unprocessed_messages(
        db, conn.user_id, messages, gmail_account_email=conn.gmail_email
    )
    return fresh, skipped, new_history_id
