import logging
import time
from typing import Any

from fastapi import status
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import build_error_payload

logger = logging.getLogger("airwise.http")

API_CSP_HEADER = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
API_PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=()"


def _apply_security_headers(headers: list[tuple[bytes, bytes]], path: str) -> list[tuple[bytes, bytes]]:
    """Attach HTTP security headers to ASGI response headers without duplicating keys."""
    additions: dict[bytes, bytes] = {
        b"x-content-type-options": b"nosniff",
        b"x-frame-options": b"DENY",
        b"referrer-policy": b"strict-origin-when-cross-origin",
        b"permissions-policy": API_PERMISSIONS_POLICY.encode("ascii"),
        b"cross-origin-resource-policy": b"cross-origin",
        b"x-permitted-cross-domain-policies": b"none",
    }

    if path not in {"/docs", "/redoc", "/openapi.json"}:
        additions[b"content-security-policy"] = API_CSP_HEADER.encode("ascii")

    if path.startswith("/api/v1/assistant/chat") or path.startswith("/api/v1/health"):
        additions[b"cache-control"] = b"no-store"

    filtered = [(k, v) for k, v in headers if k.lower() not in additions]
    for k, v in additions.items():
        filtered.append((k, v))
    return filtered


class SecurityAndLimitMiddleware:
    """Pure ASGI middleware enforcing streaming body limits, security headers, and safe access logs."""

    def __init__(self, app: ASGIApp, max_body_bytes: int = 65536) -> None:
        self.app = app
        self.max_body_bytes = max_body_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path: str = scope.get("path", "/")
        method: str = str(scope.get("method", "GET")).upper()
        raw_headers = {k.lower(): v for k, v in scope.get("headers", [])}

        content_length_raw = raw_headers.get(b"content-length")
        if content_length_raw is not None:
            try:
                content_length = int(content_length_raw.decode("ascii"))
                if content_length < 0:
                    raise ValueError("Negative Content-Length")
            except (UnicodeDecodeError, ValueError):
                await self._send_error(
                    scope,
                    receive,
                    send,
                    path=path,
                    status_code=status.HTTP_400_BAD_REQUEST,
                    code="INVALID_CONTENT_LENGTH",
                    message="Invalid Content-Length header.",
                )
                return

            if content_length > self.max_body_bytes:
                await self._send_error(
                    scope,
                    receive,
                    send,
                    path=path,
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    code="PAYLOAD_TOO_LARGE",
                    message=(
                        f"Request body exceeds maximum allowed size "
                        f"of {self.max_body_bytes} bytes."
                    ),
                )
                return

        app_receive = receive
        if method in {"POST", "PUT", "PATCH"}:
            chunks: list[bytes] = []
            total_bytes = 0
            while True:
                event = await receive()
                if event["type"] == "http.disconnect":
                    return
                if event["type"] != "http.request":
                    continue
                chunk = event.get("body", b"")
                total_bytes += len(chunk)
                if total_bytes > self.max_body_bytes:
                    await self._send_error(
                        scope,
                        receive,
                        send,
                        path=path,
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                        code="PAYLOAD_TOO_LARGE",
                        message=(
                            f"Request body exceeds maximum allowed size "
                            f"of {self.max_body_bytes} bytes."
                        ),
                    )
                    return
                if chunk:
                    chunks.append(chunk)
                if not event.get("more_body", False):
                    break

            buffered_body = b"".join(chunks)
            replayed = False

            async def replay_receive() -> Message:
                nonlocal replayed
                if not replayed:
                    replayed = True
                    return {
                        "type": "http.request",
                        "body": buffered_body,
                        "more_body": False,
                    }
                return await receive()

            app_receive = replay_receive

        start = time.perf_counter()
        response_status = 500

        async def send_with_headers(message: Message) -> None:
            nonlocal response_status
            if message["type"] == "http.response.start":
                response_status = int(message.get("status", 200))
                headers = _apply_security_headers(list(message.get("headers", [])), path)
                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, app_receive, send_with_headers)
        elapsed_ms = (time.perf_counter() - start) * 1000

        # Log only method, route path, status code, and latency (no query PII or bodies).
        logger.info(
            "%s %s -> %s (%.1f ms)",
            method,
            path,
            response_status,
            elapsed_ms,
        )

    async def _send_error(
        self,
        scope: Scope,
        receive: Receive,
        send: Send,
        *,
        path: str,
        status_code: int,
        code: str,
        message: str,
    ) -> None:
        resp = JSONResponse(
            status_code=status_code,
            content=build_error_payload(code=code, message=message),
        )

        async def send_with_headers(msg: Message) -> None:
            if msg["type"] == "http.response.start":
                headers = _apply_security_headers(list(msg.get("headers", [])), path)
                msg = {**msg, "headers": headers}
            await send(msg)

        await resp(scope, receive, send_with_headers)
