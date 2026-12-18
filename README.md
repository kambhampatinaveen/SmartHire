# SmartHire — Intelligent Job Application Tracker

SmartHire helps students and job seekers track job applications, detect recruitment emails via read-only Gmail OAuth, classify status updates with Groq AI, review uncertain detections, and receive real-time WebSocket notifications and interview reminders.

---

## Tech Stack

- **Frontend:** React 19 + TypeScript + Vite, Tailwind CSS v4, `shadcn/ui`, React Router, TanStack Query, React Hook Form + Zod
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy (async) + Alembic, PostgreSQL
- **Auth & Security:** JWT (`PyJWT`), bcrypt password hashing, Fernet encryption for stored Google OAuth tokens
- **Automation & Real-Time:** Celery + Redis + Celery Beat, WebSocket notifications via Redis Pub/Sub, Groq API

---

## Prerequisites

- **Node.js** `>= 20` and **npm** `>= 10`
- **Python** `>= 3.11` (tested with Python `3.13.14`)
- **Docker Desktop** (for PostgreSQL 16 and Redis 7)

---

## Quick Start with Docker & Docker Compose (Recommended)

### Docker Prerequisites

- **Docker Engine** `>= 24` and **Docker Compose** v2 (`docker compose`) — e.g. Docker Desktop on Windows/macOS or Docker Engine + Compose plugin on Linux.

### Architecture Overview

Six services run on a private bridge network (`smarthire_net`):
1. **`frontend`**: Multi-stage `node:22-alpine` -> `nginx:1.27-alpine` container serving `dist/` on port `80` with React Router SPA fallback and `/api/` HTTP + WebSocket proxying to `backend:8000`.
2. **`backend`**: Non-root `python:3.13-slim` container running Alembic migrations once at startup (`RUN_MIGRATIONS=true`), then FastAPI via Uvicorn on port `8000`.
3. **`postgres`**: `postgres:16-alpine` (internal only, persistent `smarthire_pgdata` volume, `pg_isready` health check).
4. **`redis`**: `redis:7-alpine` (internal only, persistent `smarthire_redisdata` volume, `redis-cli ping` health check).
5. **`celery-worker`**: Uses the backend image (`RUN_MIGRATIONS=false`) and starts only after `postgres`, `redis`, and `backend` are healthy.
6. **`celery-beat`**: Single-replica scheduler (`RUN_MIGRATIONS=false`) persisting beat state in the `smarthire_celerybeat_data` volume.

### 1. Environment Setup

Create root `.env` from `.env.example` (never commit `.env`):

```bash
cp .env.example .env
```

Generate strong cryptographic keys (`JWT_SECRET_KEY` and `TOKEN_ENCRYPTION_KEY`) and set `POSTGRES_PASSWORD`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GROQ_API_KEY`:

```bash
python -c "import secrets; print('JWT_SECRET_KEY=' + secrets.token_urlsafe(48))"
python -c "from cryptography.fernet import Fernet; print('TOKEN_ENCRYPTION_KEY=' + Fernet.generate_key().decode())"
```

- Make sure `DATABASE_URL` uses hostname `postgres` (`postgresql+asyncpg://smarthire:<password>@postgres:5432/smarthire`).
- Make sure `REDIS_URL`, `CELERY_BROKER_URL`, and `CELERY_RESULT_BACKEND` use hostname `redis`.
- In Google Cloud Console, include `http://localhost` (and `http://localhost:5173` for local Vite dev) in **Authorized JavaScript origins**, and add your matching redirect URIs (`http://localhost/api/v1/auth/google/callback` and `http://localhost/api/gmail/callback`, or `:8000` if targeting backend directly).

### 2. Build & Start Services

```bash
# Build all images
docker compose build

# Start all 6 services in the background (runs Alembic migrations automatically via backend)
docker compose up -d
```

Open `http://localhost` (frontend + `/api` Nginx proxy) and check `http://localhost/api/v1/health` (or `http://localhost:8000/api/v1/health`).

### 3. Manage, Inspect & Rebuild

```bash
# Check running containers and health status
docker compose ps

# View logs (all services or a specific service)
docker compose logs -f
docker compose logs -f backend celery-worker celery-beat

# Stop services cleanly without removing containers or volumes
docker compose stop

# Stop and remove containers while preserving PostgreSQL, Redis, and Beat volumes
docker compose down

# Rebuild and recreate a specific service (e.g., frontend or backend)
docker compose up -d --build frontend
docker compose up -d --build backend
```

### 4. Run Alembic Migrations Manually

`backend` automatically runs `alembic upgrade head` once before starting Uvicorn (`celery-worker` and `celery-beat` wait on `backend` health and never run migrations). To execute migrations manually:

```bash
docker compose exec backend alembic upgrade head
```

### 5. Reset Database (Destructive)

> **Warning:** Passing `-v` to `docker compose down` permanently deletes `smarthire_pgdata`, `smarthire_redisdata`, and `smarthire_celerybeat_data` (all users, applications, emails, and OAuth connections will be wiped).

```bash
docker compose down -v
docker compose up -d --build
```

---

## Local Non-Docker Quick Start (Windows)

Make sure Docker Desktop is running if using local Postgres/Redis containers, configure `backend/.env`, and run:

```powershell
.\start-dev.ps1
```

This launches Docker Compose (if Docker is running), FastAPI (`uvicorn`), the Celery worker (`--pool=solo` on Windows), Celery Beat, and the Vite frontend.

---

## 1. Local Non-Docker Database & Redis

> **Note:** In `docker-compose.yml`, `postgres` (5432) and `redis` (6379) stay internal to `smarthire_net` and are not published to the host by default. For non-Docker local development, either use local host PostgreSQL + Redis instances configured in `backend/.env`, or temporarily publish those ports in a `docker-compose.override.yml`.

---

## 2. Backend Setup (`backend/`)

```powershell
cd e:\smarthire\backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

Create `backend/.env` from `backend/.env.example` and generate strong secrets:

```powershell
python -c "import secrets; print('JWT_SECRET_KEY=' + secrets.token_urlsafe(48))"
python -c "from cryptography.fernet import Fernet; print('TOKEN_ENCRYPTION_KEY=' + Fernet.generate_key().decode())"
```

Run database migrations:

```powershell
alembic upgrade head
```

Start the FastAPI API server:

```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Verify health at `http://localhost:8000/api/v1/health` (and interactive Swagger docs at `http://localhost:8000/docs`).

### Celery Worker & Beat (Windows)

Run the Celery worker and Beat scheduler in **two separate terminals** inside `e:\smarthire\backend` (with `.venv` activated):

```powershell
# Terminal 1 — Celery Worker (Windows requires --pool=solo)
celery -A app.celery_app worker --loglevel=info --pool=solo

# Terminal 2 — Celery Beat (runs Gmail sync every 5 min & interview reminders every 15 min)
celery -A app.celery_app beat --loglevel=info
```

---

## 3. Frontend Setup (`frontend/`)

Create `frontend/.env` from `frontend/.env.example`:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
VITE_WS_BASE_URL=ws://localhost:8000/api/v1
```

Install & start:

```powershell
cd e:\smarthire\frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Frontend Checks
```powershell
npm run typecheck
npm run build
```

### Backend Tests
```powershell
cd e:\smarthire\backend
.\.venv\Scripts\python.exe -m pytest -v
```

---

## 4. Google Cloud (Gmail Read-Only OAuth) Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create/select a project.
2. Open **APIs & Services → Library**, search for **Gmail API**, and click **Enable**.
3. Open **APIs & Services → OAuth consent screen**:
   - Choose **External** (for personal Gmail accounts), fill in App Name (`SmartHire`) and support email.
   - Add scope: `https://www.googleapis.com/auth/gmail.readonly`.
   - Under **Test users**, add your Gmail address while in Testing mode.
4. Open **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Authorized JavaScript origins: `http://localhost:5173`
   - Authorized redirect URIs (add **both**):
     - `http://localhost:8000/api/v1/auth/google/callback` (Continue with Google login)
     - `http://localhost:8000/api/gmail/callback` (Settings → Connect Gmail)
5. Copy the **Client ID** and **Client Secret** into `backend/.env`:
   ```env
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_AUTH_REDIRECT_URI=http://localhost:8000/api/v1/auth/google/callback
   GMAIL_REDIRECT_URI=http://localhost:8000/api/gmail/callback
   ```

---

## 5. Groq API Setup (AI Email Classification)

1. Sign in to [Groq Console](https://console.groq.com/) and create an API key.
2. Add it to `backend/.env` along with the desired model name:
   ```env
   GROQ_API_KEY=gsk_...
   GROQ_MODEL=llama-3.3-70b-versatile
   AI_CONFIDENCE_THRESHOLD=0.80
   ```
   - Detections with `confidence >= AI_CONFIDENCE_THRESHOLD` (`0.80`) automatically update a matched application (never downgrading statuses backwards) or create a new application with `source="gmail"`.
   - Lower-confidence detections are queued in **Email Review** (`/email-review`) for user confirmation. Non-job emails are skipped without storing email content.

---

## Phase 4 & 5 Automation Agents

1. **Fetch Agent (`app/automation/fetch_agent.py`)**: Dispatched per-user every 5 minutes via Celery Beat with Redis distributed locks; reads Gmail incrementally (`history_id` with `404/410` timestamp fallback) and deduplicates via `IN` query against `processed_emails`.
2. **Backfill Agent (`app/automation/backfill_agent.py`)**: Triggered on initial consent/connect or `/api/gmail/rescan`; scans historical Gmail newest-first with local recruitment search queries, persists page cursors for worker restart recovery, handles `429` limits cleanly, and hands over to `history_id` incremental sync.
3. **Classifier Agent (`app/automation/classifier_agent.py`)**: Scrubs OTPs/passwords/cards/tokens (`sanitizer.py`), enforces daily Groq budgets, treats email text strictly as untrusted `<untrusted_email_data>`, and returns Pydantic-validated `application_update` or `job_opening` JSON.
4. **Job Opening Agent (`app/automation/job_opening_agent.py`)**: Verifies official platform domains (`linkedin.com`, `naukri.com`, `unstop.com`) + SPF/DKIM headers and `https://` allowlisted URLs without fetching links; deduplicates multi-job digests into `job_openings` without altering application statuses.
5. **Matcher/Updater Agent (`app/automation/matcher_agent.py`)**: Uses email `received_at` dates for timelines and latest-email-wins ordering, blocks backwards status regressions, creates missing apps (`source="gmail"`), and routes `< 0.80` confidence items to Email Review.
6. **Notification Agent (`app/automation/notification_agent.py`)**: Persists alerts and pushes live updates over WebSockets (`/api/v1/ws/notifications`).
7. **Reminder Agent (`app/automation/reminders.py`)**: Sends 24h and 1h interview reminders with Google Calendar links.

---

## API Endpoints

### Gmail OAuth & Sync (`/api/gmail`)
| Method & Path | Description |
| --- | --- |
| `GET /api/gmail/connect` | Starts separate read-only (`gmail.readonly`, offline, `prompt=consent select_account`) OAuth flow with CSRF `state` |
| `GET /api/gmail/callback` | Exchanges code, encrypts tokens at rest, stores initial `history_id`, starts backfill if consented |
| `GET /api/gmail/status` | Returns connection state (`connected` / `needs_reconnect`), email, backfill progress, and `lastSyncedAt` (no tokens) |
| `POST /api/gmail/consent` | Records explicit user consent for read-only scanning + Groq classification |
| `GET /api/gmail/backfill-status` | Returns resumable backfill progress (`scannedCount`, `foundCount`, `totalEstimate`) |
| `POST /api/gmail/rescan` | Starts or resets the resumable Gmail backfill scan |
| `POST / DELETE /api/gmail/disconnect` | Deletes stored OAuth tokens (optional `?purge_data=true`) |
| `DELETE /api/gmail/data` | Purges tokens, synced emails, detections, job openings, and Gmail-created data |
| `POST /api/gmail/sync` | Runs incremental Gmail sync immediately under per-user lock |
| `PATCH /api/gmail/preferences` | Toggles automatic background inbox scanning |

### Core API (`/api/v1`)

| Group | Method & Path | Description |
| --- | --- | --- |
| **Health** | `GET /health` | Checks PostgreSQL & Redis connectivity |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Registration, rate-limited JWT cookie auth, Google Sign-In |
| **Dashboard** | `GET /dashboard/summary` | Application counts, upcoming interviews, recent activity, pending review & new job opening counts |
| **Applications** | `GET /applications`, `POST /applications`, `GET /applications/{id}`, `PATCH /applications/{id}`, `DELETE /applications/{id}` | Scoped CRUD, search/filter/sort, notes, timeline, linked emails |
| **Job Openings** | `GET /job-openings`, `PATCH /job-openings/{id}`, `POST /job-openings/{id}/mark-applied` | Verified LinkedIn/Naukri/Unstop alerts feed, Save/Dismiss/Mark as applied |
| **Interviews** | `GET /interviews`, `POST /interviews`, `PATCH /interviews/{id}`, `GET /interviews/{id}/calendar-url` | Upcoming/past rounds & Google Calendar URL |
| **Notifications** | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/{id}`, `POST /notifications/mark-all-read` | Read/unread inbox alerts |
| **WebSocket** | `WS /ws/notifications` | Real-time notification & backfill progress stream via Redis Pub/Sub |
| **Email Review** | `GET /email-detections`, `POST /email-detections/{id}/confirm`, `PATCH /email-detections/{id}`, `POST /email-detections/{id}/reject` | Confirm, edit, or reject AI detections |
| **Settings** | `GET /settings`, `PATCH /settings/profile`, `DELETE /settings/my-data` | Profile, Gmail status, and full synced-data deletion |

See [SECURITY_AUDIT.md](SECURITY_AUDIT.md) for the security audit report, verified controls, and open production recommendations.
