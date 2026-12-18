from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.email import EmailDetection, ProcessedEmail
from app.schemas.email_review import GroqClassificationResult
from app.services.email_review_service import (
    apply_detection_to_application,
    find_matching_application,
)
from app.services.gmail_service import normalize_rfc822_msgid


def _parse_iso_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


async def match_and_update_from_email(
    db: AsyncSession,
    user_id: UUID,
    msg: dict,
    classification: GroqClassificationResult,
) -> tuple[EmailDetection | None, bool, bool]:
    """
    Record deduplication ID. Skip non-job emails without storing content.
    For job emails: auto-apply if confidence >= threshold and status != 'other',
    otherwise queue in EmailDetection(decision='pending') for review.
    Returns (detection, auto_applied, status_changed).
    """
    msg_id = msg["id"]
    acct_email = (msg.get("gmail_account_email") or "").strip().lower()
    if not classification.is_job_related:
        # Privacy: skip storing non-job email sender/subject/snippet/body
        try:
            async with db.begin_nested():
                db.add(
                    ProcessedEmail(
                        user_id=user_id,
                        gmail_account_email=acct_email,
                        gmail_message_id=msg_id,
                        gmail_thread_id=None,
                        sender_email=None,
                        subject=None,
                        snippet=None,
                        received_at=None,
                        is_recruitment_related=False,
                    )
                )
                await db.flush()
        except IntegrityError:
            pass
        return None, False, False

    settings = get_settings()
    rfc822_msgid = msg.get("rfc822_message_id") or normalize_rfc822_msgid(
        (msg.get("headers") or {}).get("message-id")
    )
    thread_verified = bool(msg.get("thread_verified", False))
    processed = ProcessedEmail(
        user_id=user_id,
        gmail_account_email=acct_email,
        gmail_message_id=msg_id,
        gmail_thread_id=msg.get("thread_id"),
        rfc822_message_id=rfc822_msgid,
        gmail_thread_verified=thread_verified,
        sender_email=msg["sender_email"][:255],
        subject=msg["subject"][:500],
        snippet=msg["snippet"],
        received_at=msg["received_at"],
        is_recruitment_related=True,
    )
    try:
        async with db.begin_nested():
            db.add(processed)
            await db.flush()
    except IntegrityError:
        return None, False, False

    company = (classification.company_name or "Unknown Company").strip()
    role = (classification.job_role or "Open Role").strip()
    mapped_status = classification.to_application_status()

    matched_app = await find_matching_application(db, user_id, company, role)
    high_confidence = (
        classification.confidence >= settings.ai_confidence_threshold
        and classification.status != "other"
    )
    decision = "confirmed" if high_confidence else "pending"

    detection = EmailDetection(
        user_id=user_id,
        application_id=matched_app.id if matched_app else None,
        processed_email_id=processed.id,
        gmail_account_email=acct_email or None,
        gmail_message_id=msg_id,
        gmail_thread_id=msg.get("thread_id"),
        rfc822_message_id=rfc822_msgid,
        gmail_thread_verified=thread_verified,
        company=company,
        role=role,
        sender_email=msg["sender_email"][:255],
        subject=msg["subject"][:500],
        snippet=msg["snippet"],
        received_at=msg["received_at"],
        current_status=matched_app.status if matched_app else None,
        detected_status=mapped_status,
        confidence_score=classification.confidence,
        extracted_interview_at=_parse_iso_datetime(classification.interview_date),
        ai_summary=classification.reason,
        decision=decision,
        auto_applied=(decision == "confirmed"),
    )
    db.add(detection)
    await db.flush()

    if decision == "confirmed":
        status_changed = await apply_detection_to_application(
            db, user_id, detection, "confirmed", allow_downgrade=False
        )
        return detection, True, status_changed

    return detection, False, False
