from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routes import (
    applications,
    auth,
    dashboard,
    email_review,
    gmail,
    health,
    interviews,
    job_openings,
    notifications,
    settings as settings_routes,
    ws,
)
from app.services.ws_manager import ws_manager

settings = get_settings()
is_prod = settings.environment.lower() != "development"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ws_manager.start()
    try:
        yield
    finally:
        await ws_manager.stop()


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    debug=False,
    docs_url=None if is_prod else "/docs",
    redoc_url=None if is_prod else "/redoc",
    openapi_url=None if is_prod else "/openapi.json",
    lifespan=lifespan,
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
    )
    if is_prod:
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
        )
    return response


@app.exception_handler(Exception)
async def sanitized_unhandled_exception_handler(_request: Request, _exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

prefix = settings.api_v1_prefix
app.include_router(health.router, prefix=prefix)
app.include_router(auth.router, prefix=prefix)
app.include_router(dashboard.router, prefix=prefix)
app.include_router(applications.router, prefix=prefix)
app.include_router(interviews.router, prefix=prefix)
app.include_router(job_openings.router, prefix=prefix)
app.include_router(notifications.router, prefix=prefix)
app.include_router(ws.router, prefix=prefix)
app.include_router(email_review.router, prefix=prefix)
app.include_router(gmail.router, prefix=prefix)
app.include_router(gmail.gmail_router, prefix="/api")
app.include_router(settings_routes.router, prefix=prefix)
