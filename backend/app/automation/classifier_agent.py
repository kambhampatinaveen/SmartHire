from typing import Any
from uuid import UUID

from app.schemas.email_review import GroqClassificationResult
from app.services.groq_classifier import (
    classify_email_with_groq,
    classify_emails_batch_with_groq,
)


async def classify_email(
    sender_email: str,
    subject: str,
    body_text: str,
    received_at_iso: str = "",
    user_id: UUID | None = None,
    candidate_urls: list[str] | None = None,
    *,
    priority: str = "live",
) -> GroqClassificationResult:
    return await classify_email_with_groq(
        sender_email=sender_email,
        subject=subject,
        body_text=body_text,
        received_at_iso=received_at_iso,
        user_id=user_id,
        candidate_urls=candidate_urls,
        priority=priority,
    )


async def classify_email_batch(
    items: list[dict[str, Any]],
    *,
    user_id: UUID | None = None,
    priority: str = "backfill",
) -> tuple[dict[str, GroqClassificationResult], int]:
    return await classify_emails_batch_with_groq(
        items,
        user_id=user_id,
        priority=priority,
    )
