import asyncio
from collections import defaultdict
from contextlib import asynccontextmanager
import secrets
import time
from uuid import UUID

import redis.asyncio as aioredis

from app.config import get_settings

_LOCAL_USER_LOCKS: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
_REDIS_LOCK_UNAVAILABLE_UNTIL: float = 0.0

_RELEASE_LUA = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"""


@asynccontextmanager
async def user_sync_lock(user_id: UUID, ttl_seconds: int = 300):
    """
    Acquire an exclusive per-user distributed lock (Redis NX EX) so a user is never
    scanned concurrently by Celery Beat, backfill, and manual Sync Now.
    Falls back to an in-process asyncio.Lock when Redis is unavailable.
    Yields True if lock was acquired, False if another scan is already in progress.
    """
    global _REDIS_LOCK_UNAVAILABLE_UNTIL
    settings = get_settings()
    lock_key = f"smarthire:lock:user_sync:{user_id}"
    token = secrets.token_hex(16)
    now = time.monotonic()

    if now >= _REDIS_LOCK_UNAVAILABLE_UNTIL:
        redis_client: aioredis.Redis | None = None
        try:
            redis_client = aioredis.from_url(
                settings.redis_url,
                decode_responses=True,
                socket_connect_timeout=0.3,
                socket_timeout=0.5,
            )
            acquired = bool(await redis_client.set(lock_key, token, nx=True, ex=ttl_seconds))
            if not acquired:
                yield False
                return
            try:
                yield True
            finally:
                try:
                    await redis_client.eval(_RELEASE_LUA, 1, lock_key, token)
                except Exception:
                    pass
            return
        except Exception:
            _REDIS_LOCK_UNAVAILABLE_UNTIL = now + 30.0
        finally:
            if redis_client is not None:
                try:
                    await redis_client.aclose()
                except Exception:
                    pass

    local_lock = _LOCAL_USER_LOCKS[str(user_id)]
    if local_lock.locked():
        yield False
        return
    async with local_lock:
        yield True
