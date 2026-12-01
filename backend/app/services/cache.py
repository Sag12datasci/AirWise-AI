from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Generic, TypeVar

T = TypeVar("T")


@dataclass(frozen=True)
class CacheEntry(Generic[T]):
    value: T
    stored_at: datetime
    expires_at: datetime
    stale_until: datetime


class AsyncTTLCache(Generic[T]):
    """In-memory bounded async-safe TTL cache supporting explicit stale-grace reads."""

    def __init__(
        self,
        default_ttl_seconds: int = 600,
        stale_ttl_seconds: int = 3600,
        max_entries: int = 256,
    ) -> None:
        self.default_ttl_seconds = default_ttl_seconds
        self.stale_ttl_seconds = stale_ttl_seconds
        self.max_entries = max(1, max_entries)
        self._entries: dict[str, CacheEntry[T]] = {}
        self._lock = asyncio.Lock()

    async def get_fresh(self, key: str, now: datetime | None = None) -> CacheEntry[T] | None:
        current = now or datetime.now(UTC)
        async with self._lock:
            entry = self._entries.get(key)
            if entry is None:
                return None
            if current <= entry.expires_at:
                return entry
            if current > entry.stale_until:
                self._entries.pop(key, None)
            return None

    async def get_stale(self, key: str, now: datetime | None = None) -> CacheEntry[T] | None:
        current = now or datetime.now(UTC)
        async with self._lock:
            entry = self._entries.get(key)
            if entry is None:
                return None
            if current <= entry.stale_until:
                return entry
            self._entries.pop(key, None)
            return None

    async def set(
        self,
        key: str,
        value: T,
        ttl_seconds: int | None = None,
        stale_ttl_seconds: int | None = None,
        now: datetime | None = None,
    ) -> CacheEntry[T]:
        current = now or datetime.now(UTC)
        ttl = ttl_seconds if ttl_seconds is not None else self.default_ttl_seconds
        stale_ttl = (
            stale_ttl_seconds if stale_ttl_seconds is not None else self.stale_ttl_seconds
        )
        effective_stale_ttl = max(ttl, stale_ttl)
        entry = CacheEntry(
            value=value,
            stored_at=current,
            expires_at=current + timedelta(seconds=ttl),
            stale_until=current + timedelta(seconds=effective_stale_ttl),
        )
        async with self._lock:
            expired_keys = [
                k for k, existing in self._entries.items() if current > existing.stale_until
            ]
            for expired_key in expired_keys:
                self._entries.pop(expired_key, None)

            if key in self._entries:
                self._entries.pop(key, None)
            elif len(self._entries) >= self.max_entries:
                oldest_key = next(iter(self._entries))
                self._entries.pop(oldest_key, None)

            self._entries[key] = entry
        return entry

    async def clear(self) -> None:
        async with self._lock:
            self._entries.clear()
