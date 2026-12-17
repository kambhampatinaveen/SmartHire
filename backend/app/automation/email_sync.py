from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import AsyncSessionLocal
from app.models.application import Application
from app.models.email import EmailDetection, ProcessedEmail
from app.models.gmail_connection import GmailConnection
from app.services.email_review_service import apply_detection_to_application
from app.services.gmail_service import fetch_recent_gmail_messages
from app.services.groq_classifier import classify_email_with_groq
from app.services.notification_service import create_notification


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


async def process_gmail_connection(db: AsyncSession, conn: GmailConnection) -> dict:
    settings = get_settings()
    messages = await fetch_recent_gmail_messages(db, conn)

    existing_ids_res = await db.execute(
        select(ProcessedEmail.gmail_message_id).where(ProcessedEmail.user_id == conn.user_id)
    )
    already_processed = set(existing_ids_res.scalars().all())

    scanned_count = 0
    skipped_count = 0
    detections_created = 0
    auto_applied_count = 0

    for msg in messages:
        msg_id = msg["id"]
        if msg_id in already_processed:
            skipped_count += 1
            continue

        scanned_count += 1
        classification = await classify_email_with_groq(
            sender_email=msg["sender_email"],
            subject=msg["subject"],
            snippet=msg["snippet"],
        )

        processed = ProcessedEmail(
            user_id=conn.user_id,
            gmail_message_id=msg_id,
            gmail_thread_id=msg.get("thread_id"),
            sender_email=msg["sender_email"][:255],
            subject=msg["subject"][:500],
            snippet=msg["snippet"],
            received_at=msg["received_at"],
            is_recruitment_related=classification.is_recruitment_email,
        )
        db.add(processed)
        await db.flush()
        already_processed.add(msg_id)

        if not classification.is_recruitment_email:
            continue

        company = (classification.company or "Unknown Company").strip()
        role = (classification.role or "Open Role").strip()

        matched_app_res = await db.execute(
            select(Application).where(
                Application.user_id == conn.user_id,
                Application.company.ilike(company),
            )
        )
        matched_app = matched_app_res.scalar_one_or_none()

        high_confidence = classification.confidence_score >= settings.ai_confidence_threshold
        decision = "confirmed" if high_confidence and matched_app else "pending"

        detection = EmailDetection(
            user_id=conn.user_id,
            application_id=matched_app.id if matched_app else None,
            processed_email_id=processed.id,
            company=company,
            role=role,
            sender_email=msg["sender_email"][:255],
            subject=msg["subject"][:500],
            snippet=msg["snippet"],
            received_at=msg["received_at"],
            current_status=matched_app.status if matched_app else None,
            detected_status=classification.detected_status,
            confidence_score=classification.confidence_score,
            extracted_interview_at=_parse_iso_datetime(classification.extracted_interview_at),
            ai_summary=classification.summary,
            decision=decision,
            auto_applied=(decision == "confirmed"),
        )
        db.add(detection)
        await db.flush()
        detections_created += 1

        if decision == "confirmed":
            auto_applied_count += 1
            await apply_detection_to_application(db, conn.user_id, detection, "confirmed")
            await create_notification(
                db=db,
                user_id=conn.user_id,
                title=f"AI updated {company} to {classification.detected_status}",
                message=f"{classification.summary} ({round(classification.confidence_score * 100)}% confidence)",
                category="ai_update",
                link_to=f"/applications/{detection.application_id}",
                commit=False,
            )
        else:
            await create_notification(
                db=db,
                user_id=conn.user_id,
                title=f"Review AI update for {company}",
                message=f"Classified as {classification.detected_status} ({round(classification.confidence_score * 100)}% confidence). Confirm in Email Review.",
                category="ai_update",
                link_to="/email-review",
                commit=False,
            )

    conn.last_synced_at = datetime.now(timezone.utc)
    await db.commit()
    return {
        "scanned": scanned_count,
        "skipped": skipped_count,
        "detectionsCreated": detections_created,
        "autoApplied": auto_applied_count,
    }


async def sync_user_gmail_by_id(db: AsyncSession, user_id: UUID) -> dict:
    res = await db.execute(
        select(GmailConnection).where(GmailConnection.user_id == user_id)
    )
    conn = res.scalar_one_or_none()
    if not conn:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Connect your Gmail account first before syncing.",
        )
    return await process_gmail_connection(db, conn)


async def sync_all_connected_users() -> dict:
    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(GmailConnection).where(GmailConnection.auto_scan_enabled.is_(True))
        )
        connections = res.scalars().all()
        processed_users = 0
        errors = 0
        for conn in connections:
            try:
                await process_gmail_connection(db, conn)
                processed_users += 1
            except Exception:
                await db.rollback()
                errors += 1
        return {"usersProcessed": processed_users, "errors": errors}
