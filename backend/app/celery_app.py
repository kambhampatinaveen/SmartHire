from celery import Celery
from celery.schedules import crontab

from app.config import get_settings

settings = get_settings()

celery_app = Celery(
    "smarthire",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
    include=["app.automation.tasks"],
)

celery_app.conf.update(
    timezone="UTC",
    enable_utc=True,
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    broker_connection_retry_on_startup=True,
    beat_schedule={
        "sync-gmail-every-5-minutes": {
            "task": "app.automation.tasks.sync_all_connected_gmails",
            "schedule": crontab(minute="*/5"),
        },
        "send-interview-reminders-every-15-minutes": {
            "task": "app.automation.tasks.dispatch_interview_reminders",
            "schedule": crontab(minute="*/15"),
        },
    },
)
