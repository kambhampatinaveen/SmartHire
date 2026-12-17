import asyncio

from app.automation.email_sync import sync_all_connected_users
from app.automation.reminders import send_due_interview_reminders
from app.celery_app import celery_app


@celery_app.task(name="app.automation.tasks.sync_all_connected_gmails")
def sync_all_connected_gmails() -> dict:
    return asyncio.run(sync_all_connected_users())


@celery_app.task(name="app.automation.tasks.dispatch_interview_reminders")
def dispatch_interview_reminders() -> dict:
    return asyncio.run(send_due_interview_reminders())
