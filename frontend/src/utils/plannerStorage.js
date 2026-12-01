const STORAGE_KEY = "airwise_planner_v1";
const MAX_ACTIVITIES = 200;

export function normalizeActivities(rawList) {
  if (!Array.isArray(rawList)) return [];

  const cleaned = [];
  for (const item of rawList.slice(0, MAX_ACTIVITIES)) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      typeof item.id !== "string" ||
      !item.id.trim() ||
      typeof item.title !== "string" ||
      !item.title.trim() ||
      typeof item.type !== "string" ||
      !item.type.trim() ||
      typeof item.time !== "string" ||
      !item.time.trim()
    ) {
      continue;
    }

    const duration = Number(item.duration);
    cleaned.push({
      id: item.id.slice(0, 80),
      title: item.title.trim().slice(0, 120),
      type: item.type.trim().slice(0, 40),
      time: item.time.trim().slice(0, 20),
      duration: Number.isFinite(duration)
        ? Math.max(5, Math.min(720, Math.round(duration)))
        : 30,
      completed: Boolean(item.completed),
      createdAt:
        typeof item.createdAt === "string" &&
        Number.isFinite(Date.parse(item.createdAt))
          ? item.createdAt
          : new Date().toISOString()
    });
  }
  return cleaned;
}

export function loadActivities() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return normalizeActivities(JSON.parse(stored));
  } catch {
    return [];
  }
}

export function saveActivities(activities) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(normalizeActivities(activities))
    );
    return true;
  } catch {
    return false;
  }
}

export function createActivity(data) {
  const duration = Number(data.duration);
  return {
    id: crypto.randomUUID(),
    title: String(data.title || "").trim().slice(0, 120),
    type: String(data.type || "outdoor").trim().slice(0, 40),
    time: String(data.time || "07:00").trim().slice(0, 20),
    duration: Number.isFinite(duration)
      ? Math.max(5, Math.min(720, Math.round(duration)))
      : 30,
    completed: false,
    createdAt: new Date().toISOString()
  };
}
