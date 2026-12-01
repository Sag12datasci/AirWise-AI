import { indoorChecklist } from "../data/indoorData.js";

const STORAGE_KEY = "airwise_indoor_checklist_v1";
const VALID_INDOOR_IDS = new Set(indoorChecklist.map(item => item.id));
const MAX_CHECKLIST_ITEMS = 50;

export function normalizeIndoorChecklist(rawList) {
  if (!Array.isArray(rawList)) return [];

  const deduped = [];
  const seen = new Set();

  for (const item of rawList.slice(0, MAX_CHECKLIST_ITEMS)) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!VALID_INDOOR_IDS.has(trimmed) || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    deduped.push(trimmed);
  }

  return deduped;
}

export function loadIndoorChecklist() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return normalizeIndoorChecklist(JSON.parse(stored));
  } catch {
    return [];
  }
}

export function saveIndoorChecklist(completed) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(normalizeIndoorChecklist(completed))
    );
    return true;
  } catch {
    return false;
  }
}
