import logging
import re

SECRET_PATTERN = re.compile(
    r"(AIza[0-9A-Za-z_-]{20,}|"
    r"AQ\.[0-9A-Za-z._-]{20,}|"
    r"Bearer\s+[A-Za-z0-9._-]+|"
    r"(?<![A-Za-z0-9_-])(?:api[_-]?key|x-api-key|x-goog-api-key|"
    r"gemini[_-]?api[_-]?key|aqi[_-]?api[_-]?key|weather[_-]?api[_-]?key|"
    r"access[_-]?token|refresh[_-]?token|client[_-]?secret|"
    r"key|token|secret|password|passwd|authorization|auth)\s*[:=]\s*[^\s&\"']+)",
    re.IGNORECASE,
)

SENSITIVE_QUERY_PARAM_PATTERN = re.compile(
    r"([?&](?:api[_-]?key|x-api-key|x-goog-api-key|gemini[_-]?api[_-]?key|"
    r"aqi[_-]?api[_-]?key|weather[_-]?api[_-]?key|key|token|access[_-]?token|"
    r"refresh[_-]?token|secret|client[_-]?secret|password|passwd|auth|authorization|"
    r"message|prompt|history|chat|email)=)[^&\s#\"']+",
    re.IGNORECASE,
)


def _redact_text(text: str) -> str:
    redacted = SENSITIVE_QUERY_PARAM_PATTERN.sub(r"\1[REDACTED]", text)
    return SECRET_PATTERN.sub("[REDACTED]", redacted)


def _is_uvicorn_access_record(record: logging.LogRecord) -> bool:
    """Return True when record carries Uvicorn AccessFormatter's 5-tuple args."""
    if not (isinstance(record.args, tuple) and len(record.args) == 5):
        return False
    if record.name == "uvicorn.access":
        return True
    client_addr, method, full_path, http_version, status_code = record.args
    return (
        isinstance(client_addr, str)
        and isinstance(method, str)
        and isinstance(full_path, str)
        and isinstance(http_version, str)
        and isinstance(status_code, int)
        and full_path.startswith("/")
    )


def _redact_color_message(
    record: logging.LogRecord, orig_args: object | None = None
) -> None:
    color_message = record.__dict__.get("color_message")
    if not isinstance(color_message, str):
        return
    if orig_args:
        try:
            color_message = color_message % orig_args
        except Exception:
            pass
    record.__dict__["color_message"] = _redact_text(color_message)


class SecretRedactingFilter(logging.Filter):
    """Redact secrets and sensitive query params while preserving Uvicorn access args."""

    def filter(self, record: logging.LogRecord) -> bool:
        if _is_uvicorn_access_record(record):
            if isinstance(record.msg, str):
                record.msg = _redact_text(record.msg)
            record.args = tuple(
                _redact_text(arg) if isinstance(arg, str) else arg
                for arg in record.args  # type: ignore[union-attr]
            )
            _redact_color_message(record)
        elif record.args:
            orig_args = record.args
            try:
                formatted = record.getMessage()
                record.msg = _redact_text(formatted)
                record.args = ()
                _redact_color_message(record, orig_args=orig_args)
            except Exception:
                if isinstance(record.msg, str):
                    record.msg = _redact_text(record.msg)
                if isinstance(record.args, dict):
                    record.args = {
                        k: _redact_text(v) if isinstance(v, str) else v
                        for k, v in record.args.items()
                    }
                elif isinstance(record.args, tuple):
                    record.args = tuple(
                        _redact_text(arg) if isinstance(arg, str) else arg
                        for arg in record.args
                    )
                _redact_color_message(record)
        elif isinstance(record.msg, str):
            record.msg = _redact_text(record.msg)
            _redact_color_message(record)

        if isinstance(record.exc_text, str):
            record.exc_text = _redact_text(record.exc_text)
        return True


def configure_logging(level: str = "INFO") -> logging.Logger:
    """Configure application and third-party library logging with secret redaction."""
    root_logger = logging.getLogger("airwise")
    root_logger.setLevel(getattr(logging, level.upper(), logging.INFO))
    redacting_filter = SecretRedactingFilter()

    if not root_logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
        )
        handler.setFormatter(formatter)
        handler.addFilter(redacting_filter)
        root_logger.addHandler(handler)
    else:
        for handler in root_logger.handlers:
            if not any(isinstance(f, SecretRedactingFilter) for f in handler.filters):
                handler.addFilter(redacting_filter)

    # Also protect third-party HTTP/SDK/server loggers from emitting API keys in URLs
    for external_name in ("httpx", "httpcore", "google_genai", "uvicorn", "uvicorn.error", "uvicorn.access"):
        ext_logger = logging.getLogger(external_name)
        if not any(isinstance(f, SecretRedactingFilter) for f in ext_logger.filters):
            ext_logger.addFilter(redacting_filter)

    root_logger.propagate = False
    return root_logger
