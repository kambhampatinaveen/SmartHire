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

## 1. Start PostgreSQL & Redis (Docker Compose)

Make sure Docker Desktop is running, then from `e:\smarthire`:

```bash
docker compose up -d
```

> **Note:** `docker-compose.yml` exposes PostgreSQL on port `5433` by default (`POSTGRES_PORT:-5433`) so it will not conflict with a local Windows PostgreSQL server running on `5432`. Redis runs on `6379`.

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
     - `http://localhost:8000/api/v1/integrations/gmail/callback` (Settings → Connect Gmail)
5. Copy the **Client ID** and **Client Secret** into `backend/.env`:
   ```env
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_AUTH_REDIRECT_URI=http://localhost:8000/api/v1/auth/google/callback
   GOOGLE_REDIRECT_URI=http://localhost:8000/api/v1/integrations/gmail/callback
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
   - Detections with `confidence_score >= AI_CONFIDENCE_THRESHOLD` that match an existing application are applied automatically with a timeline entry and notification.
   - Lower-confidence or unmatched detections are queued in **Email Review** (`/email-review`) for user confirmation.

---

## API Endpoints (`/api/v1`)

| Group | Method & Path | Description |
| --- | --- | --- |
| **Health** | `GET /health` | Checks PostgreSQL & Redis connectivity |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Registration, JWT login, current user |
| **Dashboard** | `GET /dashboard/summary` | Application counts, upcoming interviews, recent activity, pending review count |
| **Applications** | `GET /applications`, `POST /applications`, `GET /applications/{id}`, `PATCH /applications/{id}`, `DELETE /applications/{id}` | Scoped CRUD, search/filter/sort, notes, timeline, linked emails |
| **Interviews** | `GET /interviews`, `POST /interviews`, `PATCH /interviews/{id}`, `GET /interviews/{id}/calendar-url` | Upcoming/past rounds & Google Calendar URL |
| **Notifications** | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/{id}`, `POST /notifications/mark-all-read` | Read/unread inbox alerts |
| **WebSocket** | `WS /ws/notifications?token=<jwt>` | Real-time notification stream via Redis Pub/Sub |
| **Email Review** | `GET /email-detections`, `POST /email-detections/{id}/confirm`, `PATCH /email-detections/{id}`, `POST /email-detections/{id}/reject` | Confirm, edit, or reject AI detections |
| **Gmail OAuth** | `GET /integrations/gmail/auth-url`, `GET /integrations/gmail/callback`, `DELETE /integrations/gmail`, `POST /integrations/gmail/sync`, `PATCH /integrations/gmail/preferences` | Read-only Gmail OAuth, manual sync, auto-scan toggle |
| **Settings** | `GET /settings`, `PATCH /settings/profile` | Profile & Gmail status |
