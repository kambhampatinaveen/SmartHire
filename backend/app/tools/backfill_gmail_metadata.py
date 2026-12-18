import asyncio
import logging

import httpx
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal
from app.models.application import Application
from app.models.email import EmailDetection, ProcessedEmail
from app.models.gmail_connection import GmailConnection
from app.models.interview import Interview
from app.models.job_opening import JobOpening
from app.models.notification import Notification
from app.services.gmail_service import (
    GMAIL_API_BASE,
    _authed_gmail_get,
    get_valid_access_token,
    normalize_rfc822_msgid,
)

logger = logging.getLogger(__name__)


async def populate_missing_gmail_metadata(
    db: AsyncSession,
    *,
    batch_limit: int = 250,
    throttle_seconds: float = 0.05,
) -> dict[str, int]:
    """
    Resumable metadata-only backfill:
    1. Fetches messages.get?format=metadata&metadataHeaders=Message-ID for any recruitment
       ProcessedEmail lacking rfc822_message_id or gmail_thread_verified.
    2. Strips < > and validates RFC822 Message-ID strictly; verifies real threadId.
    3. Commits per batch so interrupted runs resume cleanly without duplicates.
    4. Propagates rfc822_message_id, gmail_thread_id, and gmail_thread_verified downstream.
    """
    updated_emails = 0
    propagated_detections = 0
    propagated_openings = 0
    propagated_apps = 0
    propagated_interviews = 0
    propagated_notifications = 0

    conns = (
        await db.execute(
            select(GmailConnection).where(GmailConnection.connection_status == "connected")
        )
    ).scalars().all()

    async with httpx.AsyncClient(timeout=20.0) as client:
        for conn in conns:
            missing_rows = (
                await db.execute(
                    select(ProcessedEmail)
                    .where(
                        ProcessedEmail.user_id == conn.user_id,
                        ProcessedEmail.is_recruitment_related.is_(True),
                        or_(
                            ProcessedEmail.rfc822_message_id.is_(None),
                            ProcessedEmail.gmail_thread_verified.is_(False),
                        ),
                    )
                    .limit(batch_limit)
                )
            ).scalars().all()
            if not missing_rows:
                continue
            try:
                token_holder = [await get_valid_access_token(db, conn)]
            except Exception as exc:
                logger.warning(
                    "Skipping metadata backfill user=%s err=%s", conn.user_id, type(exc).__name__
                )
                continue

            for idx, pe in enumerate(missing_rows, start=1):
                resp = await _authed_gmail_get(
                    client,
                    db,
                    conn,
                    token_holder,
                    f"{GMAIL_API_BASE}/messages/{pe.gmail_message_id}",
                    params={"format": "metadata", "metadataHeaders": "Message-ID"},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    tid = data.get("threadId")
                    hdrs = {
                        h["name"].lower(): h["value"]
                        for h in data.get("payload", {}).get("headers", [])
                    }
                    rfc822_id = normalize_rfc822_msgid(hdrs.get("message-id"))
                    if tid:
                        pe.gmail_thread_id = tid
                        pe.gmail_thread_verified = True
                    if rfc822_id:
                        pe.rfc822_message_id = rfc822_id
                    updated_emails += 1
                elif resp.status_code in (404, 410):
                    pe.gmail_thread_verified = False

                if idx % 20 == 0:
                    await db.commit()
                if throttle_seconds > 0:
                    await asyncio.sleep(throttle_seconds)

            await db.commit()

    # Propagate ProcessedEmail -> EmailDetection
    dets = (
        await db.execute(
            select(EmailDetection).where(
                EmailDetection.processed_email_id.is_not(None),
                or_(
                    EmailDetection.rfc822_message_id.is_(None),
                    EmailDetection.gmail_thread_verified.is_(False),
                ),
            )
        )
    ).scalars().all()
    if dets:
        pe_ids = {d.processed_email_id for d in dets if d.processed_email_id}
        pe_map = {
            pe.id: pe
            for pe in (
                await db.execute(select(ProcessedEmail).where(ProcessedEmail.id.in_(pe_ids)))
            ).scalars().all()
        }
        for d in dets:
            pe = pe_map.get(d.processed_email_id)
            if pe and (pe.rfc822_message_id or pe.gmail_thread_verified):
                d.gmail_message_id = pe.gmail_message_id
                d.gmail_thread_id = pe.gmail_thread_id
                if pe.rfc822_message_id:
                    d.rfc822_message_id = pe.rfc822_message_id
                d.gmail_thread_verified = pe.gmail_thread_verified
                propagated_detections += 1

    # Propagate ProcessedEmail -> JobOpening
    openings = (
        await db.execute(
            select(JobOpening).where(
                JobOpening.processed_email_id.is_not(None),
                or_(
                    JobOpening.rfc822_message_id.is_(None),
                    JobOpening.gmail_thread_verified.is_(False),
                ),
            )
        )
    ).scalars().all()
    if openings:
        pe_ids = {o.processed_email_id for o in openings if o.processed_email_id}
        pe_map = {
            pe.id: pe
            for pe in (
                await db.execute(select(ProcessedEmail).where(ProcessedEmail.id.in_(pe_ids)))
            ).scalars().all()
        }
        for o in openings:
            pe = pe_map.get(o.processed_email_id)
            if pe and (pe.rfc822_message_id or pe.gmail_thread_verified):
                o.gmail_message_id = pe.gmail_message_id
                o.gmail_thread_id = pe.gmail_thread_id
                if pe.rfc822_message_id:
                    o.rfc822_message_id = pe.rfc822_message_id
                o.gmail_thread_verified = pe.gmail_thread_verified
                propagated_openings += 1

    await db.flush()

    # Propagate latest detection -> Application
    apps = (
        await db.execute(
            select(Application).where(
                or_(
                    Application.rfc822_message_id.is_(None),
                    Application.gmail_thread_verified.is_(False),
                )
            )
        )
    ).scalars().all()
    for a in apps:
        latest_ed = (
            await db.execute(
                select(EmailDetection)
                .where(
                    EmailDetection.application_id == a.id,
                    or_(
                        EmailDetection.rfc822_message_id.is_not(None),
                        EmailDetection.gmail_thread_verified.is_(True),
                    ),
                )
                .order_by(EmailDetection.received_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if latest_ed:
            a.gmail_message_id = latest_ed.gmail_message_id
            a.gmail_thread_id = latest_ed.gmail_thread_id
            if latest_ed.rfc822_message_id:
                a.rfc822_message_id = latest_ed.rfc822_message_id
            a.gmail_thread_verified = latest_ed.gmail_thread_verified
            propagated_apps += 1

    await db.flush()

    # Propagate Application -> Interview & Notification
    interviews = (
        await db.execute(
            select(Interview).where(
                or_(
                    Interview.rfc822_message_id.is_(None),
                    Interview.gmail_thread_verified.is_(False),
                )
            )
        )
    ).scalars().all()
    for iv in interviews:
        parent_app = (
            await db.execute(select(Application).where(Application.id == iv.application_id))
        ).scalar_one_or_none()
        if parent_app and (parent_app.rfc822_message_id or parent_app.gmail_thread_verified):
            iv.gmail_message_id = parent_app.gmail_message_id
            iv.gmail_thread_id = parent_app.gmail_thread_id
            if parent_app.rfc822_message_id:
                iv.rfc822_message_id = parent_app.rfc822_message_id
            iv.gmail_thread_verified = parent_app.gmail_thread_verified
            propagated_interviews += 1

    notifs = (
        await db.execute(
            select(Notification).where(
                or_(
                    Notification.rfc822_message_id.is_(None),
                    Notification.gmail_thread_verified.is_(False),
                )
            )
        )
    ).scalars().all()
    for n in notifs:
        if n.link_to and n.link_to.startswith("/applications/"):
            app_id_part = n.link_to.removeprefix("/applications/").split("?")[0]
            app_rows = (
                await db.execute(select(Application).where(Application.user_id == n.user_id))
            ).scalars().all()
            for a in app_rows:
                if str(a.id) == app_id_part and (a.rfc822_message_id or a.gmail_thread_verified):
                    n.gmail_message_id = a.gmail_message_id
                    n.gmail_thread_id = a.gmail_thread_id
                    if a.rfc822_message_id:
                        n.rfc822_message_id = a.rfc822_message_id
                    n.gmail_thread_verified = a.gmail_thread_verified
                    propagated_notifications += 1
                    break

    await db.commit()
    return {
        "updatedEmails": updated_emails,
        "propagatedDetections": propagated_detections,
        "propagatedOpenings": propagated_openings,
        "propagatedApplications": propagated_apps,
        "propagatedInterviews": propagated_interviews,
        "propagatedNotifications": propagated_notifications,
    }


async def _cli() -> None:
    async with AsyncSessionLocal() as db:
        summary = await populate_missing_gmail_metadata(db)
        print("METADATA_BACKFILL:", summary)


if __name__ == "__main__":
    asyncio.run(_cli())
