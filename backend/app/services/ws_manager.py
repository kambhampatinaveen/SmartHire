import asyncio
import json
from collections import defaultdict
from uuid import UUID

import redis.asyncio as aioredis
from fastapi import WebSocket

from app.config import get_settings

NOTIFICATION_CHANNEL = "smarthire:notifications"


class NotificationWSManager:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = defaultdict(set)
        self._listener_task: asyncio.Task[None] | None = None

    async def connect(self, user_id: UUID, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[str(user_id)].add(websocket)

    def disconnect(self, user_id: UUID, websocket: WebSocket) -> None:
        key = str(user_id)
        self._connections[key].discard(websocket)
        if not self._connections[key]:
            self._connections.pop(key, None)

    async def send_to_user(self, user_id: str, payload: dict) -> None:
        sockets = list(self._connections.get(user_id, set()))
        if not sockets:
            return
        message = json.dumps(payload, default=str)
        dead: list[WebSocket] = []
        for ws in sockets:
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self._connections[user_id].discard(ws)

    async def _redis_listener(self) -> None:
        settings = get_settings()
        while True:
            client = aioredis.from_url(settings.redis_url, decode_responses=True)
            pubsub = client.pubsub()
            try:
                await pubsub.subscribe(NOTIFICATION_CHANNEL)
                async for msg in pubsub.listen():
                    if msg.get("type") != "message":
                        continue
                    try:
                        data = json.loads(msg["data"])
                        target_user = data.get("userId")
                        if target_user:
                            await self.send_to_user(target_user, data)
                    except Exception:
                        continue
            except asyncio.CancelledError:
                break
            except Exception:
                await asyncio.sleep(2)
            finally:
                try:
                    await pubsub.unsubscribe(NOTIFICATION_CHANNEL)
                    await pubsub.aclose()
                    await client.aclose()
                except Exception:
                    pass

    def start(self) -> None:
        if self._listener_task is None or self._listener_task.done():
            self._listener_task = asyncio.create_task(self._redis_listener())

    async def stop(self) -> None:
        if self._listener_task and not self._listener_task.done():
            self._listener_task.cancel()
            try:
                await self._listener_task
            except asyncio.CancelledError:
                pass


ws_manager = NotificationWSManager()


async def publish_ws_event(user_id: UUID | str, event_payload: dict) -> None:
    settings = get_settings()
    client = aioredis.from_url(
        settings.redis_url,
        decode_responses=True,
        socket_connect_timeout=0.3,
        socket_timeout=0.5,
    )
    try:
        await client.publish(NOTIFICATION_CHANNEL, json.dumps(event_payload, default=str))
    except Exception:
        # Fallback to direct in-process delivery if Redis Pub/Sub is temporarily unavailable
        await ws_manager.send_to_user(str(user_id), event_payload)
    finally:
        await client.aclose()


async def publish_notification_event(user_id: UUID | str, notification_payload: dict) -> None:
    event = {
        "type": "notification",
        "userId": str(user_id),
        "notification": notification_payload,
    }
    await publish_ws_event(user_id, event)
