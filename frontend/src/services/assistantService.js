import {
  checkBackendHealth,
  fetchAssistantInsight,
  sendAssistantMessage
} from "./apiClient.js";

const AI_CONSENT_STORAGE_KEY = "airwise_ai_consent_v1";
const MAX_HISTORY_TURNS = 8;
const MAX_TURN_CHARS = 1200;

export function loadAiPreferencesConsent() {
  try {
    return localStorage.getItem(AI_CONSENT_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveAiPreferencesConsent(consented) {
  try {
    localStorage.setItem(
      AI_CONSENT_STORAGE_KEY,
      consented ? "true" : "false"
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Minimize conversation history and preferences before calling backend AI.
 * Never transmits profile name, email, or unrelated localStorage data.
 */
export function buildChatRequestPayload({
  message,
  city = "Kolkata",
  history = [],
  conversationId = null,
  preferencesConsent = false,
  healthPreferences = null,
  temperatureUnit = "celsius"
}) {
  const safeHistory = (Array.isArray(history) ? history : [])
    .filter(
      item =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        item.id !== "welcome" &&
        !item.isError &&
        typeof item.content === "string" &&
        item.content.trim().length > 0
    )
    .slice(-MAX_HISTORY_TURNS)
    .map(item => ({
      role: item.role,
      content: item.content.trim().slice(0, MAX_TURN_CHARS)
    }));

  const payload = {
    message: String(message || "").trim().slice(0, 1000),
    city: String(city || "Kolkata").trim().slice(0, 80) || "Kolkata",
    preferences_consent: Boolean(preferencesConsent),
    language: "auto",
    temperature_unit: temperatureUnit === "fahrenheit" ? "fahrenheit" : "celsius",
    history: safeHistory
  };

  if (conversationId && /^[A-Za-z0-9_-]{1,64}$/.test(conversationId)) {
    payload.conversation_id = conversationId;
  }

  if (preferencesConsent && healthPreferences) {
    payload.sensitivity = healthPreferences.sensitivity || "general";
    payload.outdoor_activity = healthPreferences.outdoorActivity || "moderate";
    payload.sensitive_group = Boolean(healthPreferences.sensitiveGroup);
  }

  return payload;
}

export function requestAssistantReply(params, options = {}) {
  const payload = buildChatRequestPayload(params);
  return sendAssistantMessage(payload, options);
}

export function requestDashboardInsight(city, options = {}) {
  return fetchAssistantInsight(city, options);
}

export function requestAiHealthStatus(options = {}) {
  return checkBackendHealth(options);
}
