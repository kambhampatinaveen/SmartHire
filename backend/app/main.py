from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routes import (
    applications,
    auth,
    dashboard,
    email_review,
    gmail,
    health,
    interviews,
    notifications,
    settings as settings_routes,
    ws,
)
from app.services.ws_manager import ws_manager

settings = get_settings()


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
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

prefix = settings.api_v1_prefix
app.include_router(health.router, prefix=prefix)
app.include_router(auth.router, prefix=prefix)
app.include_router(dashboard.router, prefix=prefix)
app.include_router(applications.router, prefix=prefix)
app.include_router(interviews.router, prefix=prefix)
app.include_router(notifications.router, prefix=prefix)
app.include_router(ws.router, prefix=prefix)
app.include_router(email_review.router, prefix=prefix)
app.include_router(gmail.router, prefix=prefix)
app.include_router(settings_routes.router, prefix=prefix)
