# SmartHire Security Audit Report

**Audit Date:** 2026-12-18  
**Scope:** Backend (`backend/app`, Alembic migrations, Celery agents), Frontend (`frontend/src`), Dependency Trees (`pip-audit`, `npm audit`), Git Repository & Environment Configuration.

---

## 1. Issues Found & Remediations Applied

| Category | Finding Before Fix | Fix Applied | Verification |
| --- | --- | --- | --- |
| **PostgreSQL TLS** | `database.py` and `alembic/env.py` set `ctx.check_hostname = False` and `ctx.verify_mode = ssl.CERT_NONE` for all SSL DB URLs, even `verify-ca` / `verify-full`. | Added `build_db_ssl_context` in `app/config.py` supporting `sslmode=verify-full` (`CERT_REQUIRED` + hostname check), `verify-ca` (`CERT_REQUIRED`), and `DATABASE_SSL_ROOT_CERT`. | Verified against PostgreSQL connection in `alembic upgrade head` (Note: `sslmode=require` without a CA file encrypts transport without CA pinning per libpq spec). |
| **Fernet Key Fallback** | `security.py` silently fell back to deriving a Fernet key from `jwt_secret_key` if `TOKEN_ENCRYPTION_KEY` was missing or invalid, even in production. | Outside `ENVIRONMENT=development`, invalid or missing `TOKEN_ENCRYPTION_KEY` now raises `RuntimeError` immediately. | Tested encryption roundtrip and key isolation in `test_token_encryption_and_gmail_oauth_scope`. |
| **Brute-Force / Sync Abuse** | No rate limiting on `/api/v1/auth/login`, `/api/v1/auth/register`, `/api/gmail/sync`, or `/api/gmail/rescan`. | Added Redis-backed sliding-window rate limiter (`app/services/rate_limiter.py`) with in-memory fallback on login (10/min), register (10/min), Gmail sync (6/min), and Gmail rescan (3/min). | Verified HTTP `429` enforcement in `test_security_headers_and_login_rate_limiting`. |
| **HTTP Security Headers & Docs** | FastAPI exposed `/docs`, `/redoc`, `/openapi.json` regardless of environment; `CORSMiddleware` allowed `["*"]` methods/headers; no `X-Frame-Options` / `X-Content-Type-Options` / HSTS headers or sanitized 500 handler. | Restricted CORS methods/headers explicitly, set `debug=False`, disabled Swagger/OpenAPI outside `development`, added security response headers middleware (with HSTS in prod) and sanitized 500 handler in `app/main.py`. | Verified `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY` headers in `test_security_headers_and_login_rate_limiting`. |
| **WebSocket Security** | `/api/v1/ws/notifications` accepted connections without checking `Origin` header or confirming user existence in non-dev environments. | Added `Origin` check against `CORS_ORIGINS` and DB `User.id` check in `app/routes/ws.py`. | Verified cookie-authenticated WS connection in `test_websocket_notifications_cookie_auth`. |
| **Email PII / Secrets Before Groq** | Raw email text was forwarded to Groq without scrubbing OTPs, passwords, payment card numbers, CVVs, or bearer tokens; no per-user Groq cost caps existed. | Added `scrub_sensitive_text()` in `app/services/sanitizer.py` plus daily per-user call/token caps (`GROQ_DAILY_CALL_LIMIT`, `GROQ_DAILY_TOKEN_LIMIT`) in `app/services/rate_limiter.py`. | Verified OTP, card, password, token, and tag-escape scrubbing in `test_sanitizer_otp_card_redaction_spf_dkim_and_safe_urls`. |
| **Job Alert Phishing & Link Safety** | No sender domain, SPF/DKIM, or apply URL validation existed for job-opening emails. | Added `is_verified_job_platform_sender()` (strict domain match + SPF/DKIM pass + DKIM domain alignment) and `validate_safe_apply_url()` (`https://` only, allowlisted hosts, blocks private/loopback IPs; never opens/fetches URLs in backend). | Verified lookalike (`linkedln-jobs.com`), `spf=fail`/`dkim=fail`, `http://`, localhost, and `javascript:` rejections in pytest. |
| **Frontend Dependencies (`zod`)** | `npm audit` reported 1 high-severity vulnerability: `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`). | Upgraded `zod` in `frontend/package.json` via `npm install zod@latest`. | Re-ran `npm audit` -> `0 vulnerabilities` (362 packages audited). |
| **Frontend Tabnabbing & Dead Code** | 5 `target="_blank"` anchors used `rel="noreferrer"` without `noopener`; unused `frontend/src/services/mock-db.ts` remained on disk. | Updated all external anchors to `rel="noopener noreferrer"` and removed `mock-db.ts`. | Verified `npm run typecheck && npm run build` passes cleanly. |
| **Per-User Concurrency & Revoked Access** | Background sync had no per-user distributed lock; Google `400 invalid_grant` did not flag reconnect state. | Added Redis distributed per-user lock (`app/services/locks.py`), per-user Celery task fan-out, explicit `needs_reconnect` state + notification, and `DELETE /api/v1/settings/my-data`. | Verified two-user isolation, `needs_reconnect`, and data deletion in pytest. |

---

## 2. Dependency & Secret Scans Observed

- **Backend (`pip-audit -r backend/requirements.txt`):** `No known vulnerabilities found`.
- **Frontend (`npm audit` after `zod` upgrade):** `found 0 vulnerabilities` (`362` packages audited).
- **Git Secret History (`git grep` on commit history):** Zero API keys, OAuth secrets, or private key blocks found in tracked Git files; `.gitignore` excludes `.env`, `.env.*`, `backend/.venv`, and `celerybeat-schedule*`.
- **XSS Audit (`frontend/src`):** Zero uses of `dangerouslySetInnerHTML`; email subjects, snippets, and AI summaries are rendered as escaped React text nodes only.

---

## 3. Agent Audit Summary (Sample Email Suite)

Automated test cases (`backend/tests/test_api_and_automation.py`) executed and passed against mocked Groq/Gmail transports for all requested scenarios:
- Application progression (`Applied`, `Shortlisted`, `Interview Scheduled` + interview creation, `Offered`, `Rejected`) + monotonic status protection (`Offered` never regresses to `Applied`) + latest-email-wins chronological ordering during historical backfill.
- Job alerts from **LinkedIn**, **Naukri**, and **Unstop** (`job_opening` result type) split into deduplicated `job_openings` rows without altering application statuses.
- Non-job emails, newsletters, and scrubbed OTP emails skipped cleanly without storing sender/subject/snippet metadata.
- Phishing/lookalike senders and prompt-injection payloads stripped of `<untrusted_email_data>` delimiters and constrained to validated JSON schemas.
- Resumable Backfill (`paused_rate_limit` checkpoint recovery) and expired `historyId` (`410 Gone` -> timestamp query fallback).

---

## 4. Open Items & What Could Not Be Verified Locally

These production/infrastructure controls cannot be fully verified inside this local Windows development environment and must be checked at deployment time:
1. **Live Redis & Celery Worker Execution:** Docker Desktop / Redis (`port 6379`) was stopped during local tests, so Redis pub/sub, Redis distributed locks, and live 5-minute Celery Beat scheduling were verified via unit/mock tests (with in-memory fallbacks exercised) rather than against a live multi-worker Redis cluster.
2. **Live Google Cloud OAuth & Production Gmail Mailbox:** Real Google token exchanges (`oauth2.googleapis.com`) and live `Authentication-Results` headers from production Gmail accounts require valid Google Cloud test-user credentials and interactive user consent, so transport behavior was tested against realistic HTTP mocks.
3. **Production Deployment Controls:**
   - Enforcing HTTPS-only termination behind a reverse proxy (Nginx/Caddy/ALB) with `ENVIRONMENT=production` (so session/OAuth cookies send `Secure=True` and `/docs` is disabled).
   - Restricting `DATABASE_URL` to private VPC/allowlisted IPs with `sslmode=verify-full` and `DATABASE_SSL_ROOT_CERT`, plus automated PostgreSQL backups/point-in-time recovery.
   - Rotating/maintaining distinct `JWT_SECRET_KEY` and `TOKEN_ENCRYPTION_KEY` secrets per environment.
