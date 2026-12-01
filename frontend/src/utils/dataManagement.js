import { normalizeSettings } from "./settingsStorage.js";
import { normalizeConversationList } from "./chatStorage.js";
import { normalizeActivities } from "./plannerStorage.js";
import { normalizeEcoProgress } from "./ecoStorage.js";
import { normalizeNotifications } from "./notificationStorage.js";
import { normalizeIndoorChecklist } from "./indoorStorage.js";

const STORAGE_PREFIX = "airwise_";
const AI_CONSENT_STORAGE_KEY = "airwise_ai_consent_v1";

export const ALLOWED_BACKUP_KEYS = [
  "airwise_settings_v1",
  "airwise_chat_history_v1",
  "airwise_planner_v1",
  "airwise_eco_progress_v1",
  "airwise_indoor_checklist_v1",
  "airwise_notifications_v1"
];

const ALLOWED_BACKUP_KEY_SET = new Set(ALLOWED_BACKUP_KEYS);
const MAX_BACKUP_BYTES = 2 * 1024 * 1024; // 2 MB

const UNSAFE_HTML_OR_EXEC_RE =
  /<\s*\/?\s*(?:script|iframe|object|embed|svg|style|link|meta)\b|javascript\s*:|on(?:error|load|click|mouseover|focus)\s*=/i;

const FORBIDDEN_PROTO_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype"
]);

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function inspectDeepSafety(value, depth = 0) {
  if (depth > 25) {
    return "Backup structure exceeds maximum nesting depth.";
  }

  if (typeof value === "string") {
    if (UNSAFE_HTML_OR_EXEC_RE.test(value)) {
      return "Backup contains disallowed HTML or executable script content.";
    }
    return null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const err = inspectDeepSafety(item, depth + 1);
      if (err) return err;
    }
    return null;
  }

  if (isPlainObject(value)) {
    for (const key of Object.getOwnPropertyNames(value)) {
      if (FORBIDDEN_PROTO_KEYS.has(key)) {
        return `Backup contains forbidden property '${key}'.`;
      }
      const err = inspectDeepSafety(value[key], depth + 1);
      if (err) return err;
    }
  }

  return null;
}

function validateChatHistory(value) {
  if (!Array.isArray(value) || value.length > 100) return null;
  const cleaned = normalizeConversationList(value);
  return cleaned.length === value.length || cleaned.length > 0 ? cleaned : null;
}

function validatePlanner(value) {
  if (!Array.isArray(value) || value.length > 200) return null;
  for (const item of value) {
    if (
      !isPlainObject(item) ||
      typeof item.id !== "string" ||
      typeof item.title !== "string" ||
      typeof item.type !== "string" ||
      typeof item.time !== "string"
    ) {
      return null;
    }
  }
  return normalizeActivities(value);
}

function validateEcoProgress(value) {
  if (!isPlainObject(value)) return null;
  if (!Array.isArray(value.journeys) || !Array.isArray(value.completedChallenges)) {
    return null;
  }
  for (const j of value.journeys.slice(0, 300)) {
    if (
      !isPlainObject(j) ||
      typeof j.id !== "string" ||
      typeof j.distance !== "number" ||
      !Number.isFinite(j.distance) ||
      j.distance <= 0 ||
      typeof j.transportMode !== "string"
    ) {
      return null;
    }
  }
  return normalizeEcoProgress(value);
}

function validateIndoorChecklist(value) {
  if (!Array.isArray(value) || value.length > 50) return null;
  if (!value.every(id => typeof id === "string")) return null;
  return normalizeIndoorChecklist(value);
}

function validateNotifications(value) {
  if (!Array.isArray(value) || value.length > 100) return null;
  for (const item of value) {
    if (
      !isPlainObject(item) ||
      typeof item.id !== "string" ||
      typeof item.title !== "string" ||
      typeof item.message !== "string" ||
      typeof item.createdAt !== "string" ||
      !Number.isFinite(Date.parse(item.createdAt)) ||
      typeof item.read !== "boolean"
    ) {
      return null;
    }
  }
  return normalizeNotifications(value);
}

export function getAirWiseStorageKeys(storage = localStorage) {
  return Object.keys(storage).filter(key => key.startsWith(STORAGE_PREFIX));
}

export function getStorageSummary(storage = localStorage) {
  const keys = getAirWiseStorageKeys(storage);

  const bytes = keys.reduce((total, key) => {
    const value = storage.getItem(key) || "";
    return total + new Blob([key, value]).size;
  }, 0);

  return {
    totalKeys: keys.length,
    totalBytes: bytes,
    totalKB: (bytes / 1024).toFixed(2)
  };
}

export function buildExportBackup(storage = localStorage) {
  const data = {};

  for (const key of ALLOWED_BACKUP_KEYS) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    try {
      data[key] = JSON.parse(raw);
    } catch {
      // Skip corrupted storage entry cleanly rather than exporting invalid JSON
    }
  }

  return {
    application: "AirWise AI",
    version: "1.0.0",
    exportedAt: new Date().toISOString(),
    privacyNotice:
      "Contains personal preferences, conversations, planner items, notifications, and eco records. Keep this file private.",
    excludedFields: [AI_CONSENT_STORAGE_KEY],
    data
  };
}

export function exportApplicationData() {
  const backup = buildExportBackup();

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const date = new Date().toISOString().split("T")[0];

  link.href = url;
  link.download = `AirWise-AI-Backup-${date}.json`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return true;
}

export function validateBackupPayload(rawJsonText) {
  if (typeof rawJsonText !== "string" || !rawJsonText.trim()) {
    return { valid: false, error: "Backup file is empty." };
  }

  if (rawJsonText.length > MAX_BACKUP_BYTES) {
    return {
      valid: false,
      error: "Backup file exceeds the 2 MB maximum size limit."
    };
  }

  // Reject raw __proto__ JSON key syntax before parsing
  if (/"__proto__"\s*:|"constructor"\s*:|"prototype"\s*:/i.test(rawJsonText)) {
    return {
      valid: false,
      error: "Backup contains disallowed prototype properties."
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJsonText, (key, value) => {
      if (FORBIDDEN_PROTO_KEYS.has(key)) {
        throw new Error(`Forbidden prototype property '${key}'.`);
      }
      return value;
    });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Forbidden prototype")) {
      return {
        valid: false,
        error: "Backup contains disallowed prototype properties."
      };
    }
    return { valid: false, error: "Backup file is not valid JSON." };
  }

  const safetyErr = inspectDeepSafety(parsed);
  if (safetyErr) {
    return { valid: false, error: safetyErr };
  }

  if (
    !isPlainObject(parsed) ||
    parsed.application !== "AirWise AI" ||
    !isPlainObject(parsed.data)
  ) {
    return {
      valid: false,
      error: "Unrecognized backup format. Expected an AirWise AI JSON backup."
    };
  }

  const dataKeys = Object.getOwnPropertyNames(parsed.data);
  if (dataKeys.length === 0) {
    return { valid: false, error: "Backup contains no restorable data entries." };
  }

  const validatedEntries = {};

  for (const key of dataKeys) {
    if (key === AI_CONSENT_STORAGE_KEY) {
      // Excluded by security policy — skip silently or reject arbitrary keys
      continue;
    }
    if (!ALLOWED_BACKUP_KEY_SET.has(key)) {
      return {
        valid: false,
        error: `Backup contains unsupported or disallowed storage key '${key}'.`
      };
    }

    const rawVal = parsed.data[key];
    let normalizedVal = null;

    if (key === "airwise_settings_v1") {
      if (!isPlainObject(rawVal)) {
        return { valid: false, error: "Invalid settings object in backup." };
      }
      normalizedVal = normalizeSettings(rawVal);
    } else if (key === "airwise_chat_history_v1") {
      normalizedVal = validateChatHistory(rawVal);
    } else if (key === "airwise_planner_v1") {
      normalizedVal = validatePlanner(rawVal);
    } else if (key === "airwise_eco_progress_v1") {
      normalizedVal = validateEcoProgress(rawVal);
    } else if (key === "airwise_indoor_checklist_v1") {
      normalizedVal = validateIndoorChecklist(rawVal);
    } else if (key === "airwise_notifications_v1") {
      normalizedVal = validateNotifications(rawVal);
    }

    if (normalizedVal === null) {
      return {
        valid: false,
        error: `Backup entry '${key}' failed schema validation.`
      };
    }

    validatedEntries[key] = normalizedVal;
  }

  if (Object.keys(validatedEntries).length === 0) {
    return {
      valid: false,
      error: "No valid AirWise AI backup entries were found to restore."
    };
  }

  return {
    valid: true,
    entries: validatedEntries
  };
}

/**
 * Validate and atomically restore backup entries with rollback on partial write failure.
 * Excludes AI health-preference sharing consent from automatic restoration.
 */
export function importApplicationData(rawJsonText, storage = localStorage) {
  const validation = validateBackupPayload(rawJsonText);
  if (!validation.valid) {
    return {
      success: false,
      rolledBack: false,
      restoredKeys: [],
      error: validation.error
    };
  }

  const keysToWrite = Object.keys(validation.entries);
  const snapshot = new Map();
  for (const key of keysToWrite) {
    snapshot.set(key, storage.getItem(key));
  }
  const previousConsent = storage.getItem(AI_CONSENT_STORAGE_KEY);

  try {
    for (const key of keysToWrite) {
      storage.setItem(key, JSON.stringify(validation.entries[key]));
    }
    // Require explicit user re-opt-in for AI health preference sharing after restore
    storage.setItem(AI_CONSENT_STORAGE_KEY, "false");

    return {
      success: true,
      rolledBack: false,
      restoredKeys: keysToWrite,
      consentReset: true,
      error: null
    };
  } catch {
    // Roll back any partial writes to preserve prior local data integrity
    for (const [key, prevValue] of snapshot.entries()) {
      try {
        if (prevValue === null) {
          storage.removeItem(key);
        } else {
          storage.setItem(key, prevValue);
        }
      } catch {
        // Best-effort rollback
      }
    }
    try {
      if (previousConsent === null) {
        storage.removeItem(AI_CONSENT_STORAGE_KEY);
      } else {
        storage.setItem(AI_CONSENT_STORAGE_KEY, previousConsent);
      }
    } catch {
      // Best-effort rollback
    }

    return {
      success: false,
      rolledBack: true,
      restoredKeys: [],
      error:
        "Storage write failed while importing backup. Existing application data has been preserved."
    };
  }
}

export function clearApplicationData(storage = localStorage) {
  try {
    const keys = getAirWiseStorageKeys(storage);

    keys.forEach(key => {
      storage.removeItem(key);
    });

    return true;
  } catch {
    return false;
  }
}
