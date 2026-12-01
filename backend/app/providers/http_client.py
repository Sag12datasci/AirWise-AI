from __future__ import annotations

import asyncio
import json
import logging
from typing import Any
from urllib.parse import urlparse

import httpx

from app.core.config import ALLOWED_PROVIDER_HOSTS

logger = logging.getLogger("airwise.providers.http")


class ProviderError(Exception):
    """Base error raised by upstream environmental data providers."""


class ProviderTimeoutError(ProviderError):
    """Raised when an upstream provider request times out after retries."""


class ProviderRateLimitError(ProviderError):
    """Raised when an upstream provider rate-limits requests (HTTP 429)."""


class ProviderResponseError(ProviderError):
    """Raised when an upstream provider returns an unexpected status or payload."""


class ResilientHttpClient:
    """Shared async HTTPX wrapper with host allowlisting, bounded responses, timeouts, and retries."""

    DEFAULT_MAX_RESPONSE_BYTES = 2 * 1024 * 1024  # 2 MB

    def __init__(
        self,
        *,
        timeout_seconds: float = 8.0,
        max_retries: int = 2,
        backoff_seconds: float = 0.4,
        max_response_bytes: int = DEFAULT_MAX_RESPONSE_BYTES,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.backoff_seconds = backoff_seconds
        self.max_response_bytes = max_response_bytes
        self._transport = transport

    async def get_json(
        self,
        url: str,
        params: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> Any:
        parsed = urlparse(url)
        if parsed.scheme != "https" or parsed.hostname not in ALLOWED_PROVIDER_HOSTS:
            raise ProviderResponseError(
                f"Blocked upstream request to non-allowlisted host '{parsed.hostname}'."
            )

        safe_target = f"{parsed.hostname}{parsed.path}"
        attempts = self.max_retries + 1

        async with httpx.AsyncClient(
            timeout=httpx.Timeout(self.timeout_seconds),
            transport=self._transport,
            follow_redirects=False,
        ) as client:
            for attempt in range(attempts):
                try:
                    async with client.stream("GET", url, params=params, headers=headers) as response:
                        if response.status_code == 429:
                            retry_after_raw = response.headers.get("Retry-After")
                            retry_delay = self._parse_retry_after(retry_after_raw)
                            logger.warning(
                                "Provider rate limit (429) on %s (attempt %d/%d)",
                                safe_target,
                                attempt + 1,
                                attempts,
                            )
                            if attempt < attempts - 1 and retry_delay is not None and retry_delay <= 2.0:
                                await asyncio.sleep(retry_delay)
                                continue
                            raise ProviderRateLimitError(
                                f"Upstream provider {safe_target} returned HTTP 429 rate limit."
                            )

                        if response.status_code >= 500:
                            logger.warning(
                                "Provider server error %d on %s (attempt %d/%d)",
                                response.status_code,
                                safe_target,
                                attempt + 1,
                                attempts,
                            )
                            if attempt < attempts - 1:
                                await asyncio.sleep(self.backoff_seconds * (2**attempt))
                                continue
                            raise ProviderResponseError(
                                f"Upstream provider {safe_target} failed with HTTP {response.status_code}."
                            )

                        if response.status_code != 200:
                            raise ProviderResponseError(
                                f"Upstream provider {safe_target} returned HTTP {response.status_code}."
                            )

                        content_len_header = response.headers.get("Content-Length")
                        if content_len_header:
                            try:
                                content_len_val = int(content_len_header)
                                if content_len_val < 0 or content_len_val > self.max_response_bytes:
                                    raise ProviderResponseError(
                                        f"Upstream response from {safe_target} exceeds maximum allowed size."
                                    )
                            except ValueError:
                                pass

                        chunks: list[bytes] = []
                        total_bytes = 0
                        async for chunk in response.aiter_bytes():
                            total_bytes += len(chunk)
                            if total_bytes > self.max_response_bytes:
                                raise ProviderResponseError(
                                    f"Upstream response from {safe_target} exceeds maximum allowed size."
                                )
                            chunks.append(chunk)

                        raw_body = b"".join(chunks)
                        try:
                            return json.loads(raw_body.decode("utf-8"))
                        except (UnicodeDecodeError, ValueError) as exc:
                            raise ProviderResponseError(
                                f"Invalid JSON payload received from {safe_target}."
                            ) from exc
                except httpx.TimeoutException as exc:
                    logger.warning(
                        "Provider timeout on %s (attempt %d/%d)",
                        safe_target,
                        attempt + 1,
                        attempts,
                    )
                    if attempt < attempts - 1:
                        await asyncio.sleep(self.backoff_seconds * (2**attempt))
                        continue
                    raise ProviderTimeoutError(
                        f"Upstream request to {safe_target} timed out."
                    ) from exc
                except httpx.HTTPError as exc:
                    logger.warning(
                        "Provider transport error on %s (attempt %d/%d): %s",
                        safe_target,
                        attempt + 1,
                        attempts,
                        type(exc).__name__,
                    )
                    if attempt < attempts - 1:
                        await asyncio.sleep(self.backoff_seconds * (2**attempt))
                        continue
                    raise ProviderResponseError(
                        f"Upstream transport failure for {safe_target}."
                    ) from exc

        raise ProviderResponseError(f"Exhausted retries for {safe_target}.")

    @staticmethod
    def _parse_retry_after(raw: str | None) -> float | None:
        if not raw:
            return None
        try:
            delay = float(raw.strip())
            return delay if delay >= 0 else None
        except ValueError:
            return None
