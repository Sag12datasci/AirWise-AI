const STORAGE_KEY = "airwise_notifications_v1";
const VALID_TYPES = new Set(["aqi", "summary", "weather", "eco"]);
const MAX_NOTIFICATIONS = 100;

export function normalizeNotifications(rawList) {
  if (!Array.isArray(rawList)) return [];

  const cleaned = [];
  for (const item of rawList.slice(0, MAX_NOTIFICATIONS)) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      typeof item.id !== "string" ||
      !item.id.trim() ||
      typeof item.title !== "string" ||
      !item.title.trim() ||
      typeof item.message !== "string" ||
      !item.message.trim() ||
      typeof item.createdAt !== "string" ||
      !Number.isFinite(Date.parse(item.createdAt)) ||
      typeof item.read !== "boolean"
    ) {
      continue;
    }

    cleaned.push({
      id: item.id.slice(0, 80),
      type: VALID_TYPES.has(item.type) ? item.type : "aqi",
      title: item.title.slice(0, 120),
      message: item.message.slice(0, 500),
      createdAt: item.createdAt,
      read: item.read,
      isDemo: Boolean(item.isDemo),
      ...(typeof item.isEstimated === "boolean"
        ? { isEstimated: item.isEstimated }
        : {}),
      ...(typeof item.fingerprint === "string" && item.fingerprint.length <= 120
        ? { fingerprint: item.fingerprint }
        : {})
    });
  }
  return cleaned;
}

export function loadNotifications() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return normalizeNotifications(JSON.parse(stored));
  } catch {
    return [];
  }
}

export function saveNotifications(notifications) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(normalizeNotifications(notifications))
    );
    return true;
  } catch {
    return false;
  }
}

export function createNotification({
  type,
  title,
  message,
  isDemo = true,
  fingerprint = undefined
}) {
  return {
    id: crypto.randomUUID(),
    type: VALID_TYPES.has(type) ? type : "aqi",
    title: String(title || "").slice(0, 120),
    message: String(message || "").slice(0, 500),
    createdAt: new Date().toISOString(),
    read: false,
    isDemo: Boolean(isDemo),
    ...(fingerprint ? { fingerprint: String(fingerprint).slice(0, 120) } : {})
  };
}

export function formatNotificationTime(timestamp) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Unknown time";
  }

  const minutes = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 60000)
  );

  if (minutes < 1) return "Just now";

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  if (minutes < 1440) {
    return `${Math.floor(minutes / 60)} hr ago`;
  }

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}
