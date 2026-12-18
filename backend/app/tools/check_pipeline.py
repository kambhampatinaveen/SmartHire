"""
Diagnostic CLI for verifying the entire SmartHire email -> AI -> DB -> API pipeline.
Run: python -m app.tools.check_pipeline
Security: NEVER logs or prints OAuth tokens, API keys, passwords, or email bodies.
"""
import asyncio
from pathlib import Path
import sys

import httpx
import redis.asyncio as aioredis
from sqlalchemy import func, inspect, select

from app.automation.backfill_agent import BACKFILL_GMAIL_QUERY
from app.celery_app import celery_app
from app.config import get_settings
from app.database import AsyncSessionLocal, engine
from app.models import (
    AgentRun,
    Application,
    EmailDetection,
    GmailConnection,
    Interview,
    JobOpening,
    Notification,
    ProcessedEmail,
    User,
)
from app.services.gmail_service import get_valid_access_token
from app.services.security import create_access_token, decrypt_secret


def _row(step: str, status: str, detail: str) -> str:
    return f"[{status:<4}] {step:<26} | {detail}"


async def run_diagnostics() -> int:
    settings = get_settings()
    lines: list[str] = []
    failures = 0

    def record(step: str, passed: bool, detail: str) -> None:
        nonlocal failures
        if not passed:
            failures += 1
        lines.append(_row(step, "PASS" if passed else "FAIL", detail))

    # 1. Services: FastAPI, PostgreSQL, Redis, Celery
    fastapi_ok = False
    base_api_url = "http://127.0.0.1:8000"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.get(f"{base_api_url}/api/v1/health")
            fastapi_ok = r.status_code in (200, 503)
    except Exception:
        fastapi_ok = False
    record("1a. FastAPI HTTP", fastapi_ok, "127.0.0.1:8000 reachable" if fastapi_ok else "127.0.0.1:8000 unreachable")

    db_ok = False
    table_names: list[str] = []
    try:
        async with engine.connect() as conn:
            table_names = await conn.run_sync(lambda c: sorted(inspect(c).get_table_names()))
        db_ok = True
    except Exception as exc:
        db_ok = False
        lines.append(_row("1b. PostgreSQL", "FAIL", type(exc).__name__))
        failures += 1
    if db_ok:
        record("1b. PostgreSQL", True, f"connected ({len(table_names)} tables)")

    redis_ok = False
    try:
        rc = aioredis.from_url(settings.redis_url, socket_connect_timeout=1.0, socket_timeout=1.0)
        await rc.ping()
        await rc.aclose()
        redis_ok = True
    except Exception as exc:
        redis_ok = False
        record("1c. Redis", False, f"unreachable ({type(exc).__name__})")
    if redis_ok:
        record("1c. Redis", True, "ping OK")

    celery_app.loader.import_default_modules()
    reg_tasks = sorted(t for t in celery_app.tasks if t.startswith("app."))
    beat_ok = "sync-gmail-every-5-minutes" in celery_app.conf.beat_schedule
    record(
        "1d. Celery Tasks/Beat",
        bool(reg_tasks) and beat_ok,
        f"{len(reg_tasks)} tasks registered, beat_5min={beat_ok}",
    )

    if not db_ok:
        for line in lines:
            print(line)
        return 1

    async with AsyncSessionLocal() as db:
        # 2. Database counts
        counts = {}
        for name, model in [
            ("users", User),
            ("gmail_connections", GmailConnection),
            ("processed_emails", ProcessedEmail),
            ("email_detections", EmailDetection),
            ("applications", Application),
            ("job_openings", JobOpening),
            ("interviews", Interview),
            ("notifications", Notification),
            ("agent_runs", AgentRun),
        ]:
            counts[name] = (await db.execute(select(func.count()).select_from(model))).scalar_one()
        required_tables = {"users", "gmail_connections", "processed_emails", "applications", "job_openings", "agent_runs"}
        schema_ok = required_tables.issubset(set(table_names))
        record("2. DB Schema & Counts", schema_ok, str(counts))

        # 3. Gmail connection, refresh token decrypt, tokeninfo scopes, live messages.list
        conns = (await db.execute(select(GmailConnection))).scalars().all()
        if not conns:
            record("3. Gmail Connection", False, "0 rows in gmail_connections")
            record("4. Backfill State", False, "no connected account")
            record("5. Fetch & Filter", False, "no connected account")
        else:
            conn = conns[0]
            ref_decrypt_ok = False
            if conn.encrypted_refresh_token:
                try:
                    _ = decrypt_secret(conn.encrypted_refresh_token)
                    ref_decrypt_ok = True
                except Exception:
                    ref_decrypt_ok = False

            granted_scope = ""
            gmail_list_count = 0
            gmail_api_ok = False
            try:
                tok = await get_valid_access_token(db, conn)
                async with httpx.AsyncClient(timeout=15.0) as client:
                    ti = await client.get(
                        "https://oauth2.googleapis.com/tokeninfo",
                        params={"access_token": tok},
                    )
                    if ti.status_code == 200:
                        granted_scope = ti.json().get("scope", "")
                    ml = await client.get(
                        "https://gmail.googleapis.com/gmail/v1/users/me/messages",
                        headers={"Authorization": f"Bearer {tok}"},
                        params={"maxResults": 10},
                    )
                    if ml.status_code == 200:
                        gmail_api_ok = True
                        gmail_list_count = len(ml.json().get("messages", []))

                    # 5. Filter funnel check on latest 50 messages
                    r_all = await client.get(
                        "https://gmail.googleapis.com/gmail/v1/users/me/messages",
                        headers={"Authorization": f"Bearer {tok}"},
                        params={"maxResults": 50},
                    )
                    r_bf = await client.get(
                        "https://gmail.googleapis.com/gmail/v1/users/me/messages",
                        headers={"Authorization": f"Bearer {tok}"},
                        params={"maxResults": 50, "q": BACKFILL_GMAIL_QUERY},
                    )
                    all_ids = {m["id"] for m in r_all.json().get("messages", [])}
                    bf_ids = {m["id"] for m in r_bf.json().get("messages", [])}
                    matched_in_latest = len(all_ids & bf_ids)
                    filter_line = (
                        "5. Fetch & Filter",
                        gmail_api_ok and len(bf_ids) > 0,
                        f"latest_50_kept={matched_in_latest}/{len(all_ids)}, backfill_page_total={len(bf_ids)}",
                    )
            except Exception as exc:
                filter_line = ("5. Fetch & Filter", False, f"Gmail query failed ({type(exc).__name__})")

            record(
                "3. Gmail Connection",
                ref_decrypt_ok and gmail_api_ok and "gmail.readonly" in granted_scope,
                f"user={conn.user_id} email={conn.gmail_email} status={conn.connection_status} refresh_decrypt={ref_decrypt_ok} scope={granted_scope or 'unknown'} sample_msgs={gmail_list_count}",
            )
            record(
                "4. Backfill State",
                conn.backfill_status == "completed",
                f"status={conn.backfill_status} scanned={conn.backfill_scanned_count} found={conn.backfill_found_count} est={conn.backfill_total_estimate} history_id={conn.history_id}",
            )
            record(*filter_line)

        # 6. Groq key + model validation + live JSON call
        groq_ok = False
        groq_detail = "GROQ_API_KEY not set"
        if settings.groq_api_key.strip():
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    gm = await client.get(
                        "https://api.groq.com/openai/v1/models",
                        headers={"Authorization": f"Bearer {settings.groq_api_key}"},
                    )
                    models = [m["id"] for m in gm.json().get("data", [])] if gm.status_code == 200 else []
                    model_valid = settings.groq_model in models
                    gc = await client.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers={
                            "Authorization": f"Bearer {settings.groq_api_key}",
                            "Content-Type": "application/json",
                        },
                        json={
                            "model": settings.groq_model,
                            "temperature": 0.1,
                            "response_format": {"type": "json_object"},
                            "messages": [
                                {"role": "system", "content": 'Return JSON {"ok": true}.'},
                                {"role": "user", "content": "ping"},
                            ],
                        },
                    )
                    groq_ok = model_valid and gc.status_code == 200
                    groq_detail = f"model={settings.groq_model} available={model_valid} test_http={gc.status_code}"
            except Exception as exc:
                groq_detail = f"error={type(exc).__name__}"
        record("6. Groq Model & JSON", groq_ok, groq_detail)

        # 7. Saved classified rows
        saved_ok = (counts["applications"] + counts["job_openings"] + counts["email_detections"]) > 0
        record(
            "7. Classification/Save",
            saved_ok,
            f"processed={counts['processed_emails']} apps={counts['applications']} jobs={counts['job_openings']} review={counts['email_detections']}",
        )

        # 8. Live API endpoint checks
        api_ok = False
        if fastapi_ok:
            users = (await db.execute(select(User))).scalars().all()
            target_user = None
            if conns:
                target_user = next((u for u in users if u.id == conns[0].user_id), None)
            if target_user is None and users:
                target_user = users[0]
            if target_user:
                tok = create_access_token(target_user.id)
                statuses = {}
                async with httpx.AsyncClient(
                    base_url=base_api_url,
                    cookies={settings.session_cookie_name: tok},
                    timeout=10.0,
                ) as api:
                    for ep in [
                        "/api/v1/dashboard/summary",
                        "/api/v1/applications",
                        "/api/v1/interviews",
                        "/api/v1/email-detections",
                        "/api/v1/job-openings",
                        "/api/v1/notifications",
                        "/api/gmail/status",
                    ]:
                        resp = await api.get(ep)
                        statuses[ep] = resp.status_code
                api_ok = all(code == 200 for code in statuses.values())
                record("8. API Endpoints", api_ok, str(statuses))
            else:
                record("8. API Endpoints", False, "no user row to test auth endpoints")
        else:
            record("8. API Endpoints", False, "FastAPI server offline")

    # 9. Frontend env & CORS alignment
    fe_env_path = Path(__file__).resolve().parents[3] / "frontend" / ".env"
    fe_ok = fe_env_path.exists()
    fe_detail = "frontend/.env missing"
    if fe_ok:
        env_text = fe_env_path.read_text(encoding="utf-8")
        has_api = "http://localhost:8000/api/v1" in env_text
        cors_ok = any("5173" in origin for origin in settings.cors_origins)
        fe_ok = has_api and cors_ok
        fe_detail = f"api_env={has_api} cors_origins={settings.cors_origins}"
    record("9. Frontend & CORS", fe_ok, fe_detail)

    for line in lines:
        print(line)
    print(f"\nSummary: {len(lines) - failures}/{len(lines)} checks passed, {failures} failed.")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(run_diagnostics()))
