from datetime import datetime, timezone
import logging
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.email import ProcessedEmail
from app.models.job_opening import JobOpening
from app.schemas.email_review import GroqClassificationResult
from app.services.gmail_service import normalize_rfc822_msgid
from app.services.job_opening_service import compute_job_opening_dedup_hash
from app.services.sanitizer import is_verified_job_platform_sender, validate_safe_apply_url

logger = logging.getLogger(__name__)


def _parse_iso_dt(raw: str | None) -> datetime | None:
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


async def process_job_opening_email(
    db: AsyncSession,
    user_id: UUID,
    msg: dict,
    classification: GroqClassificationResult,
) -> int:
    """
    Job Opening Agent:
    - Verifies sender domain (linkedin.com, naukri.com, unstop.com + official subdomains) AND SPF/DKIM.
    - Validates apply URLs strictly as https:// on allowlisted hosts (never fetches URLs).
    - Splits multi-job alert digests into individual deduplicated JobOpening rows.
    - NEVER alters or creates Application statuses.
    """
    msg_id = msg["id"]
    acct_email = (msg.get("gmail_account_email") or "").strip().lower()
    headers = msg.get("headers") or {"from": msg.get("sender_email", "")}
    verified, verified_source, rejection_reason = is_verified_job_platform_sender(
        msg.get("sender_email", ""), headers
    )
    if not verified or not verified_source:
        logger.info(
            "Rejected unverified job alert email user=%s reason=%s",
            user_id,
            rejection_reason,
        )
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
        return 0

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
        sender_email=msg.get("sender_email", "")[:255],
        subject=msg.get("subject", "")[:500],
        snippet=msg.get("snippet", ""),
        received_at=msg.get("received_at"),
        is_recruitment_related=True,
    )
    try:
        async with db.begin_nested():
            db.add(processed)
            await db.flush()
    except IntegrityError:
        return 0

    created_count = 0
    seen_hashes: set[str] = set()
    for item in classification.job_openings:
        safe_url = validate_safe_apply_url(item.apply_url)
        if not safe_url:
            continue
        company = item.company.strip()[:140]
        title = item.title.strip()[:200]
        if not company or not title:
            continue

        dedup_hash = compute_job_opening_dedup_hash(company, title, safe_url)
        if dedup_hash in seen_hashes:
            continue
        seen_hashes.add(dedup_hash)

        existing = (
            await db.execute(
                select(JobOpening.id).where(
                    JobOpening.user_id == user_id,
                    JobOpening.dedup_hash == dedup_hash,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            continue

        posted_dt = _parse_iso_dt(item.posted_date) or msg.get("received_at")
        deadline_dt = _parse_iso_dt(item.deadline)
        opening = JobOpening(
            user_id=user_id,
            processed_email_id=processed.id,
            gmail_account_email=acct_email or None,
            gmail_message_id=msg_id,
            gmail_thread_id=msg.get("thread_id"),
            rfc822_message_id=rfc822_msgid,
            gmail_thread_verified=thread_verified,
            source=verified_source,
            title=title,
            company=company,
            location=item.location.strip()[:140] if item.location else None,
            apply_url=safe_url,
            posted_at=posted_dt,
            deadline_at=deadline_dt,
            confidence_score=item.confidence,
            status="new",
            dedup_hash=dedup_hash,
        )
        db.add(opening)
        created_count += 1

    await db.flush()
    return created_count
