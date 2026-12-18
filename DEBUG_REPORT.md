# SmartHire Pipeline Debug Report

**Date:** 2026-12-18  
**Problem Reported:** Dashboard, Applications, Email Review, Job Openings, and Notifications displayed zero data despite connecting Gmail.

---

## Step 1 Diagnostic Findings (Baseline Before Fixes)

| Check | Status | Observed Evidence |
| --- | --- | --- |
| **1. Services Running** | **FAIL** | FastAPI (`0.0.0.0:8000`), PostgreSQL (`5432`), and Vite (`localhost:5173`) were running, **but** Docker Desktop, Redis (`6379`), Celery Worker (`--pool=solo`), and Celery Beat were NOT running. Registered Celery tasks (`4`) only load lazily (`celery_app.loader.import_default_modules()`). |
| **2. Database & Migrations** | **PASS / EMPTY** | Alembic `0004_job_openings_backfill (head)` matched all `12` tables. Initial counts: `users=2` (`kambhampatinaveen5@gmail.com` had 0 connections; `naveenkambhampati12@gmail.com` owned the `gmail_connections` row), `processed_emails=0`, `applications=0`, `job_openings=0`, `email_detections=0`. |
| **3. Gmail Connection** | **PASS** | Saved for `user_id=2e7bf835-f411-43a7-a0cb-a77162bfdb28` (`gmail_email=kambhampatinaveen5@gmail.com`). Refresh & access tokens decrypted cleanly. Google `tokeninfo` returned `200` with `scope=https://www.googleapis.com/auth/gmail.readonly`. Gmail API `messages.list` returned `20` messages (`resultSizeEstimate=201`). |
| **4. Backfill State** | **FAIL** | `backfill_status='idle'`, `privacy_consented_at=None`, `backfill_scanned_count=0`. Initial OAuth callback saved `history_id='276817'`, causing both prior `Sync Now` `agent_runs` to query only future changes after `'276817'` (`processed=0, created=0`), skipping existing mailbox messages. |
| **5. Fetch & Filter** | **PASS** | Live `newer_than:7d` and `BACKFILL_GMAIL_QUERY` both returned `20` messages (`estimate=201`). Across the latest `100` emails: `22` dropped by `-category:promotions -category:social`, `49` dropped by keyword filter, leaving `29/100` (including real `linkedin.com` job alerts passing `spf=pass` and `dkim=pass`). |
| **6. Groq Model & Key** | **FAIL** | `GROQ_API_KEY` loaded, **but** `GROQ_MODEL=llama-3.3-70b-versatile` returned **HTTP `404` (`model_not_found`)** against `https://api.groq.com/openai/v1/models`. Only `11` models were available on this key (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, etc.). |
| **7. Classification & Saving** | **FAIL** | Blocked by Steps 1, 4, and 6 (`0` rows). Also found a post-rollback `MissingGreenlet` bug (`run.id`/`conn.id` access after `db.rollback()`), a `backfill_scanned_count` over-count on interrupted pages, and `AgentRun.detections_created` reset inside the page loop. |
| **8. API Endpoints** | **PASS** | All `10` endpoints returned HTTP `200` with matching schemas/keys. |
| **9. Frontend & CORS** | **PASS** | `frontend/.env` (`VITE_API_BASE_URL=http://localhost:8000/api/v1`) and CORS (`http://localhost:5173`) aligned cleanly with zero mock data (`mock-db.ts` deleted). |

---

## Root Causes & Fixes Applied

1. **Invalid `GROQ_MODEL` (`404 model_not_found`)**
   - **Cause:** `llama-3.3-70b-versatile` returned `404` for the configured Groq key.
   - **Fix:** Switched `backend/.env` and `config.py` default to available JSON-capable models (`openai/gpt-oss-20b` / `qwen/qwen3.8-27b` verified HTTP `200`), added explicit `RuntimeError("GroqModelNotFound")` on `404` and automatic fallback without `response_format` if Groq returns `400 json_validate_failed` (`app/services/groq_classifier.py`).

2. **Existing Emails Skipped on `Sync Now` & Never-Started Backfill**
   - **Cause:** Connecting Gmail set `history_id` at connect time, so `Sync Now` only asked Gmail for future changes (`startHistoryId`) while `backfill_status` stayed `idle` and `privacy_consented_at` was `None`.
   - **Fix:** Updated `email_sync.py` & `fetch_agent.py` to use `force_query_fallback=True` when `backfill_status == "idle"` and `processed_emails == 0`; added explicit **Sync status** card + **Run backfill now** button in Settings (`SettingsPage.tsx`) and `POST /api/gmail/run-backfill` (`routes/gmail.py`).

3. **SQLAlchemy Async `MissingGreenlet` & Counter Bugs in Backfill/Sync**
   - **Cause:** `db.rollback()` after a `429` or failed message expired `run.id` / `conn.id`, causing `MissingGreenlet` when re-querying `AgentRun`/`GmailConnection`; `backfill_scanned_count` counted full page size on partial interrupted pages; `found_count` reset per page before writing `AgentRun.detections_created`.
   - **Fix:** Cached plain `UUID` values `run_id`/`conn_id` before any rollback, tracked `page_processed` and `total_found_in_run` accurately (`backfill_agent.py`, `email_sync.py`).

4. **Redis Connect Timeout Slowing Health/Rate-Limiter Fallbacks**
   - **Cause:** `aioredis.from_url(...)` without `socket_connect_timeout` caused multi-second stalls when Redis (`6379`) was stopped.
   - **Fix:** Added `socket_connect_timeout` + 30s unavailability cooldown in `rate_limiter.py`, `locks.py`, `ws_manager.py`, and `routes/health.py`.

5. **CLI Diagnostics & UI Observability**
   - Added `python -m app.tools.check_pipeline` (`backend/app/tools/check_pipeline.py`) checking all 9 pipeline stages without printing tokens, keys, or email bodies.
   - Added the **Sync status** card to Settings displaying connection state, granted scopes, last sync time, last error (`lastErrorCode`), backfill progress (`scanned / found / remaining`), and **Run backfill now**.

---

## Live Backfill & Verification Results

- **Connected Account Scanned:** `naveenkambhampati12@gmail.com` (connected Gmail: `kambhampatinaveen5@gmail.com`)
- **Total Mails Scanned & Sent to Groq:** **`250`** (`processed_emails=250`, `groq_calls=250`)
  - Recruitment / Job Alert emails kept: **`33`** (remaining **`217`** non-job/newsletter emails stored ID-only without metadata)
- **Final Classification Breakdown Saved in PostgreSQL:**
  - **Applied:** `1` (`Stackular — Full Stack Developer Intern`, `2026-12-15`)
  - **Shortlisted:** `1` (`K-Hub — Research Translation Engineer`, `2026-07-06`)
  - **Interview Scheduled:** `0`
  - **Offered:** `1` (`Unknown Company — Open Role`, `2026-07-24`)
  - **Rejected:** `0`
  - **Job Openings:** `44` total (`41` LinkedIn + `2` Naukri `new`; `1` LinkedIn `dismissed`)
  - **Needs Review (`pending`):** `0` (`5` total detections: `3` confirmed, `1` edited, `1` rejected)
- **Dashboard API (`/api/v1/dashboard/summary`):** Returned exact matching numbers (`totalApplications: 3`, `Applied: 1`, `Shortlisted: 1`, `Offered: 1`, `pendingEmailReviews: 0`, `newJobOpeningsCount: 43`).
- **Deduplication Proof:** Re-scanning the latest 20 emails (`newer_than:7d`) through `filter_unprocessed_messages` skipped all `10/10` matching messages already in `processed_emails` (`skipped_duplicates=10`, `0` processed twice).
- **Backfill Completion Note:** After `250` calls (`openai/gpt-oss-120b` + `openai/gpt-oss-20b` + `qwen/qwen3.8-27b`), Groq free-tier rate limits (`100` requests/window per model) paused the remaining older pages cleanly (`backfill_status = "paused_rate_limit"`, `last_error_code = "GroqRateLimit429"`) with the page cursor preserved.

---

## Automated Tests

- `backend/.venv/Scripts/python.exe -m pytest -v`: **20 passed** (`0` failed, `0` skipped) including regression tests for Groq `400` fallback / `404` error, `Sync Now` idle-fallback, post-rollback `AgentRun` accuracy, and mid-page `429` `backfill_scanned_count`.
- `frontend`: `npm run typecheck && npm run build` passed.

---

## What Still Requires Your Action

1. **Log into the matching SmartHire account (`naveenkambhampati12@gmail.com`):** Database has two user accounts (`kambhampatinaveen5@gmail.com` without a Gmail link, and `naveenkambhampati12@gmail.com` which holds your connected Gmail, `3` applications, and `44` job openings). Sign in as `naveenkambhampati12@gmail.com` to view all scanned data, or connect Gmail under `kambhampatinaveen5@gmail.com` if preferred.
2. **Start Docker Desktop for Redis + Celery Beat (5-minute auto-sync & finishing remaining backfill pages):**
   ```powershell
   docker compose up -d
   .\start-dev.ps1
   ```
   Wait for the Groq free-tier request limit (`x-ratelimit-reset-requests`) to reset or configure a higher-tier Groq key in `backend/.env`, then click **Run backfill now** in Settings (or let Celery Beat resume automatically) to finish any remaining older pages beyond the first `250` emails.
