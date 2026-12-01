const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";
const DEFAULT_TIMEOUT_MS = 8000;

function resolveBaseUrl() {
  const configured = import.meta.env?.VITE_API_BASE_URL;
  const raw =
    typeof configured === "string" && configured.trim()
      ? configured.trim()
      : DEFAULT_API_BASE_URL;

  if (raw.startsWith("/")) {
    return raw.replace(/\/+$/, "");
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return raw.replace(/\/+$/, "");
    }
  } catch {
    // Fall back to default local backend URL if VITE_API_BASE_URL is invalid
  }

  return DEFAULT_API_BASE_URL;
}

function resolveTimeoutMs() {
  const raw = Number(import.meta.env?.VITE_API_TIMEOUT_MS);

  return Number.isFinite(raw) && raw > 0
    ? raw
    : DEFAULT_TIMEOUT_MS;
}

export const API_BASE_URL = resolveBaseUrl();
export const API_V1_PREFIX = "/api/v1";

export class ApiError extends Error {
  constructor(
    message,
    { status = 0, code = "API_ERROR", details = [], retryAfter = null } = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
  }
}

async function request(path, options = {}) {
  const {
    method = "GET",
    body,
    signal,
    timeoutMs = resolveTimeoutMs(),
    headers = {}
  } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let forwardAbort = null;
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      forwardAbort = () => controller.abort();
      signal.addEventListener("abort", forwardAbort, { once: true });
    }
  }

  try {
    const response = await fetch(`${API_BASE_URL}${API_V1_PREFIX}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });

    const contentType = response.headers.get("content-type") || "";
    let payload = null;
    if (contentType.includes("application/json")) {
      try {
        payload = await response.json();
      } catch {
        throw new ApiError("Received a malformed response from the AirWise AI backend.", {
          status: response.status,
          code: "INVALID_RESPONSE"
        });
      }
    }

    if (!response.ok) {
      const errorBody = payload?.error;
      const retryHeader = response.headers.get("Retry-After");
      const parsedRetry = retryHeader ? Number(retryHeader) : null;
      throw new ApiError(
        errorBody?.message || `Request failed with status ${response.status}.`,
        {
          status: response.status,
          code: errorBody?.code || `HTTP_${response.status}`,
          details: Array.isArray(errorBody?.details) ? errorBody.details : [],
          retryAfter: Number.isFinite(parsedRetry) ? parsedRetry : null
        }
      );
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error?.name === "AbortError") {
      throw new ApiError("Backend request timed out or was cancelled.", {
        code: signal?.aborted ? "REQUEST_CANCELLED" : "REQUEST_TIMEOUT"
      });
    }

    throw new ApiError("Unable to reach the AirWise AI backend service.", {
      code: "NETWORK_ERROR"
    });
  } finally {
    clearTimeout(timeoutId);
    if (signal && forwardAbort) {
      signal.removeEventListener("abort", forwardAbort);
    }
  }
}

export function checkBackendHealth(options) {
  return request("/health", options);
}

export function fetchLocations(options) {
  return request("/locations", options);
}

export function fetchCurrentAqi(city = "Kolkata", options) {
  const params = new URLSearchParams({ city });
  return request(`/aqi/current?${params.toString()}`, options);
}

export function fetchAqiForecast(city = "Kolkata", hours = 12, options) {
  const params = new URLSearchParams({
    city,
    hours: String(hours)
  });
  return request(`/aqi/forecast?${params.toString()}`, options);
}

export function fetchCurrentWeather(city = "Kolkata", options) {
  const params = new URLSearchParams({ city });
  return request(`/weather/current?${params.toString()}`, options);
}

export function fetchAqiMap(city = "Kolkata", options) {
  const params = new URLSearchParams({ city });
  return request(`/aqi/map?${params.toString()}`, options);
}

export function sendAssistantMessage(payload, options = {}) {
  return request("/assistant/chat", {
    timeoutMs: 22000,
    ...options,
    method: "POST",
    body: payload
  });
}

export function fetchAssistantInsight(
  city = "Kolkata",
  { refresh = false, ...options } = {}
) {
  const params = new URLSearchParams({ city });
  if (refresh) {
    params.set("refresh", "true");
  }
  return request(`/assistant/insight?${params.toString()}`, {
    timeoutMs: 16000,
    ...options
  });
}
