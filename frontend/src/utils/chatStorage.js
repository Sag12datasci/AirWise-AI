import { welcomeMessage } from "../data/assistantData.js";

const STORAGE_KEY = "airwise_chat_history_v1";
const MAX_CONVERSATIONS = 50;
const MAX_MESSAGES_PER_CONV = 200;
const MAX_MESSAGE_CHARS = 8000;

function isValidIsoTimestamp(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function normalizeMessageMeta(rawMeta) {
  if (!rawMeta || typeof rawMeta !== "object" || Array.isArray(rawMeta)) {
    return null;
  }

  const safeNotes = Array.isArray(rawMeta.safetyNotes)
    ? rawMeta.safetyNotes
        .filter(item => typeof item === "string" && item.trim())
        .slice(0, 5)
        .map(item => item.slice(0, 300))
    : [];

  return {
    ...(typeof rawMeta.city === "string" ? { city: rawMeta.city.slice(0, 80) } : {}),
    ...(typeof rawMeta.provider === "string" ? { provider: rawMeta.provider.slice(0, 80) } : {}),
    ...(typeof rawMeta.model === "string" ? { model: rawMeta.model.slice(0, 80) } : {}),
    ...(typeof rawMeta.mode === "string" ? { mode: rawMeta.mode.slice(0, 40) } : {}),
    ...(typeof rawMeta.isGenerative === "boolean" ? { isGenerative: rawMeta.isGenerative } : {}),
    ...(typeof rawMeta.isFallback === "boolean" ? { isFallback: rawMeta.isFallback } : {}),
    ...(typeof rawMeta.fallbackReason === "string"
      ? { fallbackReason: rawMeta.fallbackReason.slice(0, 300) }
      : {}),
    ...(typeof rawMeta.dataSource === "string" ? { dataSource: rawMeta.dataSource.slice(0, 120) } : {}),
    ...(isValidIsoTimestamp(rawMeta.dataTimestamp) ? { dataTimestamp: rawMeta.dataTimestamp } : {}),
    ...(typeof rawMeta.dataFreshness === "string"
      ? { dataFreshness: rawMeta.dataFreshness.slice(0, 40) }
      : {}),
    ...(typeof rawMeta.aqi === "number" && Number.isFinite(rawMeta.aqi) ? { aqi: rawMeta.aqi } : {}),
    ...(typeof rawMeta.aqiStatus === "string" ? { aqiStatus: rawMeta.aqiStatus.slice(0, 40) } : {}),
    ...(typeof rawMeta.timezone === "string" ? { timezone: rawMeta.timezone.slice(0, 64) } : {}),
    ...(typeof rawMeta.preferencesShared === "boolean"
      ? { preferencesShared: rawMeta.preferencesShared }
      : {}),
    ...(safeNotes.length ? { safetyNotes: safeNotes } : {}),
    ...(typeof rawMeta.disclaimer === "string" ? { disclaimer: rawMeta.disclaimer.slice(0, 400) } : {})
  };
}

function normalizeMessage(msg) {
  if (
    !msg ||
    typeof msg !== "object" ||
    Array.isArray(msg) ||
    (msg.role !== "user" && msg.role !== "assistant") ||
    typeof msg.content !== "string" ||
    !msg.content.trim()
  ) {
    return null;
  }

  const safeMeta = normalizeMessageMeta(msg.meta);

  return {
    id:
      typeof msg.id === "string" && msg.id.trim()
        ? msg.id.slice(0, 80)
        : crypto.randomUUID(),
    role: msg.role,
    content: msg.content.slice(0, MAX_MESSAGE_CHARS),
    timestamp: isValidIsoTimestamp(msg.timestamp)
      ? msg.timestamp
      : new Date().toISOString(),
    ...(typeof msg.isError === "boolean" ? { isError: msg.isError } : {}),
    ...(safeMeta ? { meta: safeMeta } : {})
  };
}

export function normalizeConversationList(rawList) {
  if (!Array.isArray(rawList)) return [];

  const cleaned = [];
  for (const item of rawList.slice(0, MAX_CONVERSATIONS)) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      typeof item.id !== "string" ||
      !item.id.trim() ||
      !Array.isArray(item.messages)
    ) {
      continue;
    }

    const validMessages = item.messages
      .slice(-MAX_MESSAGES_PER_CONV)
      .map(normalizeMessage)
      .filter(Boolean);

    if (validMessages.length === 0) continue;

    cleaned.push({
      id: item.id.slice(0, 80),
      title:
        typeof item.title === "string" && item.title.trim()
          ? item.title.trim().slice(0, 100)
          : "Conversation",
      createdAt: isValidIsoTimestamp(item.createdAt)
        ? item.createdAt
        : new Date().toISOString(),
      updatedAt: isValidIsoTimestamp(item.updatedAt)
        ? item.updatedAt
        : new Date().toISOString(),
      messages: validMessages
    });
  }
  return cleaned;
}

export function createConversation() {
  return {
    id: crypto.randomUUID(),
    title: "New Conversation",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [{ ...welcomeMessage }]
  };
}

export function loadConversations() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return normalizeConversationList(JSON.parse(stored));
  } catch {
    return [];
  }
}

export function saveConversations(conversations) {
  try {
    const normalized = normalizeConversationList(conversations);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function generateChatTitle(message) {
  const title = String(message || "").trim().replace(/\s+/g, " ");
  return title.length > 35 ? title.slice(0, 35) + "..." : title;
}
