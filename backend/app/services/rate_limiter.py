import asyncio
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import hashlib
import json
import logging
import re
import time
from typing import Any, AsyncIterator
from uuid import UUID

from fastapi import HTTPException, status
import redis.asyncio as aioredis

from app.config import get_settings

logger = logging.getLogger(__name__)

# In-process fallback windows when Redis is unavailable (e.g., local tests or stopped Redis)
_MEMORY_WINDOWS: dict[str, deque[float]] = defaultdict(deque)
_MEMORY_BUDGETS: dict[str, dict[str, int]] = {}
_MEMORY_MODEL_MIN: dict[str, dict[str, int]] = {}
_MEMORY_MODEL_DAY: dict[str, dict[str, int]] = {}
_MEMORY_MODEL_COOLDOWN: dict[str, tuple[datetime, str]] = {}
_MEMORY_CLS_CACHE: dict[str, dict[str, Any]] = {}
_MEMORY_SEMAPHORES: dict[str, asyncio.Semaphore] = {}
_REDIS_UNAVAILABLE_UNTIL: float = 0.0

def clear_memory_rate_limiter_state() -> None:
    _MEMORY_WINDOWS.clear()
    _MEMORY_BUDGETS.clear()
    _MEMORY_MODEL_MIN.clear()
    _MEMORY_MODEL_DAY.clear()
    _MEMORY_MODEL_COOLDOWN.clear()
    _MEMORY_CLS_CACHE.clear()
    _MEMORY_SEMAPHORES.clear()


def _opt_int(val: object, default: int) -> int:
    return val if isinstance(val, int) and not isinstance(val, bool) else default


def _duration_part_init():
    pass
_DURATION_PART_RE = re.compile(r"(\d+(?:\.\d+)?)(ms|h|m|s)")


def parse_groq_duration(raw: str | None) -> float | None:
    """Parse Retry-After numbers or Groq duration strings like '20h52m48s', '1m12.5s', '157ms'."""
    if not raw:
        return None
    s = raw.strip().lower()
    if not s:
        return None
    if re.fullmatch(r"\d+(?:\.\d+)?", s):
        return float(s)
    matches = _DURATION_PART_RE.findall(s)
    if not matches:
        return None
    total = 0.0
    for val_str, unit in matches:
        val = float(val_str)
        if unit == "ms":
            total += val / 1000.0
        elif unit == "s":
            total += val
        elif unit == "m":
            total += val * 60.0
        elif unit == "h":
            total += val * 3600.0
    return total


def compute_email_content_hash(sender: str, subject: str, trimmed_body: str) -> str:
    normalized = f"{sender.strip().lower()}|{subject.strip().lower()}|{trimmed_body.strip()}"
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


async def _get_redis() -> aioredis.Redis | None:
    global _REDIS_UNAVAILABLE_UNTIL
    now = time.monotonic()
    if now < _REDIS_UNAVAILABLE_UNTIL:
        return None
    settings = get_settings()
    try:
        client = aioredis.from_url(
            settings.redis_url,
            decode_responses=True,
            socket_connect_timeout=0.3,
            socket_timeout=0.5,
        )
        await client.ping()
        return client
    except Exception:
        _REDIS_UNAVAILABLE_UNTIL = now + 30.0
        return None


async def enforce_rate_limit(
    key: str,
    max_requests: int,
    window_seconds: int,
    detail: str = "Too many requests. Please slow down and try again shortly.",
) -> None:
    """Sliding-window rate limiter backed by Redis with an in-memory fallback."""
    redis_client = await _get_redis()
    if redis_client is not None:
        redis_key = f"smarthire:rl:{key}"
        try:
            count = await redis_client.incr(redis_key)
            if count == 1:
                await redis_client.expire(redis_key, window_seconds)
            if count > max_requests:
                raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=detail)
            return
        finally:
            await redis_client.aclose()

    now = time.monotonic()
    bucket = _MEMORY_WINDOWS[key]
    cutoff = now - window_seconds
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    if len(bucket) >= max_requests:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=detail)
    bucket.append(now)


async def check_groq_budget(user_id: UUID, estimated_tokens: int = 1000) -> bool:
    """Check whether the user is still within daily Groq call and token limits."""
    settings = get_settings()
    day_key = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    redis_key = f"smarthire:groq_budget:{user_id}:{day_key}"

    redis_client = await _get_redis()
    if redis_client is not None:
        try:
            raw = await redis_client.hmget(redis_key, "calls", "tokens")
            calls = int(raw[0] or 0)
            tokens = int(raw[1] or 0)
            return (
                calls < settings.groq_daily_call_limit
                and (tokens + estimated_tokens) <= settings.groq_daily_token_limit
            )
        finally:
            await redis_client.aclose()

    entry = _MEMORY_BUDGETS.get(redis_key, {"calls": 0, "tokens": 0})
    return (
        entry["calls"] < settings.groq_daily_call_limit
        and (entry["tokens"] + estimated_tokens) <= settings.groq_daily_token_limit
    )


async def record_groq_usage(user_id: UUID, tokens_used: int) -> None:
    """Increment per-user daily Groq call and token counters."""
    day_key = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    redis_key = f"smarthire:groq_budget:{user_id}:{day_key}"
    tokens_safe = max(0, int(tokens_used))

    redis_client = await _get_redis()
    if redis_client is not None:
        try:
            await redis_client.hincrby(redis_key, "calls", 1)
            await redis_client.hincrby(redis_key, "tokens", tokens_safe)
            await redis_client.expire(redis_key, 90000)
            return
        finally:
            await redis_client.aclose()

    entry = _MEMORY_BUDGETS.setdefault(redis_key, {"calls": 0, "tokens": 0})
    entry["calls"] += 1
    entry["tokens"] += tokens_safe


async def check_model_rate_capacity(
    model: str,
    estimated_tokens: int,
    *,
    priority: str = "live",
) -> tuple[bool, datetime | None, str | None]:
    """
    Shared Redis gate across all Celery workers and users for a given Groq model.
    Returns (allowed, reset_at_if_blocked, reason).
    Live 5-minute sync ('live') gets priority over historical backfill ('backfill').
    """
    settings = get_settings()
    now = datetime.now(timezone.utc)
    minute_bucket = int(now.timestamp() // 60)
    day_str = now.strftime("%Y-%m-%d")
    cooldown_key = f"smarthire:groq:cooldown:{model}"
    min_key = f"smarthire:groq:min:{model}:{minute_bucket}"
    day_key = f"smarthire:groq:day:{model}:{day_str}"

    rpm_limit = max(1, _opt_int(getattr(settings, "groq_rpm_limit", None), 25))
    tpm_limit = max(500, _opt_int(getattr(settings, "groq_tpm_limit", None), 7000))
    daily_call_limit = max(1, _opt_int(getattr(settings, "groq_daily_call_limit", None), 90))
    daily_token_limit = max(1000, _opt_int(getattr(settings, "groq_daily_token_limit", None), 250000))
    reserve_raw = max(0, _opt_int(getattr(settings, "groq_live_priority_reserve_requests", None), 10))
    reserve = reserve_raw if priority == "backfill" and daily_call_limit > reserve_raw else 0
    effective_daily_calls = max(1, daily_call_limit - reserve)

    redis_client = await _get_redis()
    if redis_client is not None:
        try:
            raw_cd = await redis_client.get(cooldown_key)
            if raw_cd:
                cd_data = json.loads(raw_cd)
                reset_dt = datetime.fromisoformat(cd_data["reset_at"])
                if reset_dt.tzinfo is None:
                    reset_dt = reset_dt.replace(tzinfo=timezone.utc)
                if reset_dt > now:
                    return False, reset_dt, cd_data.get("reason", "cooldown")
                await redis_client.delete(cooldown_key)

            raw_min = await redis_client.hmget(min_key, "calls", "tokens")
            min_calls = int(raw_min[0] or 0)
            min_tokens = int(raw_min[1] or 0)
            if min_calls >= rpm_limit or (min_tokens + estimated_tokens) > tpm_limit:
                next_min = datetime.fromtimestamp((minute_bucket + 1) * 60, tz=timezone.utc)
                return False, next_min, "minute_tpm_or_rpm_limit"

            raw_day = await redis_client.hmget(day_key, "calls", "tokens")
            day_calls = int(raw_day[0] or 0)
            day_tokens = int(raw_day[1] or 0)
            if day_calls >= effective_daily_calls or (day_tokens + estimated_tokens) > daily_token_limit:
                next_day = (now + timedelta(hours=1)).replace(minute=0, second=0, microsecond=0)
                return False, next_day, "daily_model_budget_limit"
            return True, None, None
        finally:
            await redis_client.aclose()

    cd_entry = _MEMORY_MODEL_COOLDOWN.get(model)
    if cd_entry and cd_entry[0] > now:
        return False, cd_entry[0], cd_entry[1]

    min_entry = _MEMORY_MODEL_MIN.get(f"{model}:{minute_bucket}", {"calls": 0, "tokens": 0})
    if min_entry["calls"] >= rpm_limit or (min_entry["tokens"] + estimated_tokens) > tpm_limit:
        return False, datetime.fromtimestamp((minute_bucket + 1) * 60, tz=timezone.utc), "minute_tpm_or_rpm_limit"

    day_entry = _MEMORY_MODEL_DAY.get(f"{model}:{day_str}", {"calls": 0, "tokens": 0})
    if day_entry["calls"] >= effective_daily_calls or (day_entry["tokens"] + estimated_tokens) > daily_token_limit:
        return False, now + timedelta(hours=1), "daily_model_budget_limit"
    return True, None, None


async def set_model_cooldown(model: str, reset_at: datetime, reason: str) -> None:
    now = datetime.now(timezone.utc)
    if reset_at.tzinfo is None:
        reset_at = reset_at.replace(tzinfo=timezone.utc)
    ttl = max(5, int((reset_at - now).total_seconds()) + 2)
    payload = json.dumps({"reset_at": reset_at.isoformat(), "reason": reason})

    redis_client = await _get_redis()
    if redis_client is not None:
        try:
            await redis_client.set(f"smarthire:groq:cooldown:{model}", payload, ex=ttl)
            return
        finally:
            await redis_client.aclose()

    _MEMORY_MODEL_COOLDOWN[model] = (reset_at, reason)


async def record_model_usage(model: str, tokens_used: int) -> None:
    now = datetime.now(timezone.utc)
    minute_bucket = int(now.timestamp() // 60)
    day_str = now.strftime("%Y-%m-%d")
    min_key = f"smarthire:groq:min:{model}:{minute_bucket}"
    day_key = f"smarthire:groq:day:{model}:{day_str}"
    toks = max(0, int(tokens_used))

    redis_client = await _get_redis()
    if redis_client is not None:
        try:
            await redis_client.hincrby(min_key, "calls", 1)
            await redis_client.hincrby(min_key, "tokens", toks)
            await redis_client.expire(min_key, 120)
            await redis_client.hincrby(day_key, "calls", 1)
            await redis_client.hincrby(day_key, "tokens", toks)
            await redis_client.expire(day_key, 90000)
            return
        finally:
            await redis_client.aclose()

    me = _MEMORY_MODEL_MIN.setdefault(f"{model}:{minute_bucket}", {"calls": 0, "tokens": 0})
    me["calls"] += 1
    me["tokens"] += toks
    de = _MEMORY_MODEL_DAY.setdefault(f"{model}:{day_str}", {"calls": 0, "tokens": 0})
    de["calls"] += 1
    de["tokens"] += toks


async def sync_model_headers_from_groq(model: str, headers: Any, status_code: int) -> datetime | None:
    """Inspect real Groq x-ratelimit-* & Retry-After headers and synchronize shared Redis cooldown state."""
    now = datetime.now(timezone.utc)
    lowered = {str(k).lower(): str(v) for k, v in (headers or {}).items()}
    retry_secs = parse_groq_duration(lowered.get("retry-after"))
    reset_req_secs = parse_groq_duration(lowered.get("x-ratelimit-reset-requests"))
    reset_tok_secs = parse_groq_duration(lowered.get("x-ratelimit-reset-tokens"))

    rem_req_raw = lowered.get("x-ratelimit-remaining-requests")
    rem_tok_raw = lowered.get("x-ratelimit-remaining-tokens")
    rem_req = int(rem_req_raw) if rem_req_raw and rem_req_raw.isdigit() else None
    rem_tok = int(rem_tok_raw) if rem_tok_raw and rem_tok_raw.isdigit() else None

    reset_at: datetime | None = None
    reason = ""
    if status_code == 429:
        wait_secs = retry_secs
        if wait_secs is None:
            if rem_req is not None and rem_req <= 0 and reset_req_secs:
                wait_secs = reset_req_secs
            elif reset_tok_secs and reset_tok_secs > 1.0:
                wait_secs = reset_tok_secs
            elif reset_req_secs:
                wait_secs = reset_req_secs
            else:
                wait_secs = 60.0
        wait_secs = max(2.0, wait_secs)
        reset_at = now + timedelta(seconds=wait_secs)
        reason = "rpd_exhausted" if (rem_req is not None and rem_req <= 0) or wait_secs > 120 else "tpm_or_rpm_429"
        if wait_secs > 20.0 or (rem_req is not None and rem_req <= 0):
            await set_model_cooldown(model, reset_at, reason)
    elif rem_req is not None and rem_req <= 0 and reset_req_secs:
        reset_at = now + timedelta(seconds=max(5.0, reset_req_secs))
        await set_model_cooldown(model, reset_at, "rpd_exhausted")
    elif rem_tok is not None and rem_tok < 300 and reset_tok_secs and reset_tok_secs > 5.0:
        reset_at = now + timedelta(seconds=reset_tok_secs)
        await set_model_cooldown(model, reset_at, "tpm_exhausted")

    return reset_at


@asynccontextmanager
async def groq_concurrency_slot(model: str) -> AsyncIterator[None]:
    """Limit concurrent in-flight Groq requests across workers using Redis counter with jitter wait."""
    settings = get_settings()
    limit = max(1, _opt_int(getattr(settings, "groq_max_concurrency", None), 1))
    redis_client = await _get_redis()
    slot_key = f"smarthire:groq:inflight:{model}"
    acquired = False

    if redis_client is not None:
        try:
            for _ in range(25):
                val = await redis_client.incr(slot_key)
                await redis_client.expire(slot_key, 45)
                if val <= limit:
                    acquired = True
                    break
                await redis_client.decr(slot_key)
                await asyncio.sleep(0.35)
            yield
        finally:
            if acquired:
                try:
                    cur = await redis_client.decr(slot_key)
                    if cur < 0:
                        await redis_client.set(slot_key, 0, ex=45)
                except Exception:
                    pass
            await redis_client.aclose()
        return

    sem = _MEMORY_SEMAPHORES.get(model)
    if sem is None:
        sem = asyncio.Semaphore(limit)
        _MEMORY_SEMAPHORES[model] = sem
    async with sem:
        yield


async def get_cached_classification(content_hash: str) -> dict[str, Any] | None:
    redis_client = await _get_redis()
    cache_key = f"smarthire:groq:cls_cache:{content_hash}"
    if redis_client is not None:
        try:
            raw = await redis_client.get(cache_key)
            if raw:
                return json.loads(raw)
        except Exception:
            return None
        finally:
            await redis_client.aclose()
    return _MEMORY_CLS_CACHE.get(content_hash)


async def set_cached_classification(content_hash: str, result_dict: dict[str, Any]) -> None:
    redis_client = await _get_redis()
    cache_key = f"smarthire:groq:cls_cache:{content_hash}"
    if redis_client is not None:
        try:
            await redis_client.set(cache_key, json.dumps(result_dict), ex=7 * 86400)
            return
        except Exception:
            return
        finally:
            await redis_client.aclose()
    if len(_MEMORY_CLS_CACHE) > 2000:
        _MEMORY_CLS_CACHE.clear()
    _MEMORY_CLS_CACHE[content_hash] = result_dict
