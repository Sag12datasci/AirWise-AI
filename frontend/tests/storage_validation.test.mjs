import assert from "node:assert/strict";
import test from "node:test";

import {
  loadAiPreferencesConsent,
  saveAiPreferencesConsent
} from "../src/services/assistantService.js";
import { transportModes } from "../src/data/ecoData.js";
import { calculateImpact } from "../src/utils/ecoUtils.js";
import { loadConversations, normalizeConversationList, saveConversations } from "../src/utils/chatStorage.js";
import { buildExportBackup, importApplicationData, validateBackupPayload } from "../src/utils/dataManagement.js";
import { loadEcoProgress, normalizeEcoProgress, saveEcoProgress } from "../src/utils/ecoStorage.js";
import { loadIndoorChecklist, normalizeIndoorChecklist, saveIndoorChecklist } from "../src/utils/indoorStorage.js";
import { normalizeNotificationEngineMeta } from "../src/utils/notificationEngine.js";
import { loadNotifications, normalizeNotifications, saveNotifications } from "../src/utils/notificationStorage.js";
import { loadActivities, normalizeActivities, saveActivities } from "../src/utils/plannerStorage.js";
import { getDefaultSettings, loadSettings, normalizeSettings, saveSettings } from "../src/utils/settingsStorage.js";

function installMockLocalStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  const mock = {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    key(idx) {
      return Array.from(store.keys())[idx] ?? null;
    },
    get length() {
      return store.size;
    }
  };
  return { store, mock };
}

test("all localStorage modules recover gracefully from corrupted JSON, bad schemas, and oversized payloads", () => {
  const originalLS = globalThis.localStorage;
  const { store, mock } = installMockLocalStorage({
    airwise_planner_v1: "{broken json",
    airwise_eco_progress_v1: "not-json",
    airwise_chat_history_v1: "[broken",
    airwise_notifications_v1: "null",
    airwise_indoor_checklist_v1: "{\"bad\":1}",
    airwise_settings_v1: "{bad-settings",
    airwise_ai_consent_v1: "maybe"
  });

  try {
    globalThis.localStorage = mock;

    assert.deepEqual(loadActivities(), []);
    assert.deepEqual(loadEcoProgress(), { completedChallenges: [], journeys: [] });
    assert.deepEqual(loadConversations(), []);
    assert.deepEqual(loadNotifications(), []);
    assert.deepEqual(loadIndoorChecklist(), []);
    assert.deepEqual(loadSettings(), getDefaultSettings());
    assert.equal(loadAiPreferencesConsent(), false);

    // Planner: bounds duration & record count, rejects invalid items, preserves valid
    const oversizedPlanner = [
      { id: "valid-1", title: "Morning Walk", type: "walking", time: "06:30", duration: 45, completed: false, createdAt: "2026-11-28T06:00:00Z" },
      { id: "bad-dur", title: "Run", type: "running", time: "07:00", duration: -5, completed: true, createdAt: "bad-date" },
      ...Array.from({ length: 220 }, (_, i) => ({
        id: `extra-${i}`,
        title: `Activity ${i}`,
        type: "walking",
        time: "08:00",
        duration: 20
      }))
    ];
    assert.equal(saveActivities(oversizedPlanner), true);
    const loadedActivities = loadActivities();
    assert.equal(loadedActivities.length, 200);
    assert.equal(loadedActivities[0].id, "valid-1");
    assert.equal(loadedActivities[1].duration, 5);
    assert.ok(Number.isFinite(Date.parse(loadedActivities[1].createdAt)));

    // Eco progress: validates distances, deduplicates challenges, and matches ecoUtils emission factors
    const metroImpact = calculateImpact(12, "metro", "car");
    assert.ok(metroImpact);
    const expectedSaved =
      12 * transportModes.find(m => m.id === "car").emissionFactor -
      12 * transportModes.find(m => m.id === "metro").emissionFactor;
    assert.ok(Math.abs(metroImpact.emissionsSaved - expectedSaved) < 1e-12);
    assert.ok(Math.abs(metroImpact.emissionsSaved - 1.74) < 1e-12);
    saveEcoProgress({
      completedChallenges: ["car-free-trip", "car-free-trip", "", 123],
      journeys: [
        {
          id: "j-ok",
          transportMode: "metro",
          baselineMode: "car",
          distance: 12,
          emissions: metroImpact.emissions,
          baselineEmissions: metroImpact.baselineEmissions,
          emissionsSaved: metroImpact.emissionsSaved,
          createdAt: "2026-11-28T08:00:00Z"
        },
        { id: "j-zero", transportMode: "walking", distance: 0 },
        { id: "j-huge", transportMode: "bus", distance: 50000 }
      ]
    });
    const loadedEco = loadEcoProgress();
    assert.deepEqual(loadedEco.completedChallenges, ["car-free-trip"]);
    assert.equal(loadedEco.journeys.length, 1);
    assert.equal(loadedEco.journeys[0].baselineMode, "car");
    assert.equal(loadedEco.journeys[0].emissions, 0.42);
    assert.equal(loadedEco.journeys[0].baselineEmissions, 2.16);
    assert.equal(loadedEco.journeys[0].emissionsSaved, 1.74);

    // Chat history: bounds conversations/messages, strips unknown roles & excessive lengths
    const hugeMsg = "a".repeat(9500);
    saveConversations([
      {
        id: "conv-ok",
        title: "Kolkata Check",
        createdAt: "invalid",
        updatedAt: "2026-11-28T09:00:00Z",
        messages: [
          { role: "tool", content: "ignored" },
          { role: "user", content: hugeMsg },
          { role: "assistant", content: "  " }
        ]
      }
    ]);
    const loadedChats = loadConversations();
    assert.equal(loadedChats.length, 1);
    assert.equal(loadedChats[0].messages.length, 1);
    assert.equal(loadedChats[0].messages[0].content.length, 8000);

    // Notifications & indoor checklist & settings & AI consent round-trips
    saveNotifications([
      { id: "n1", type: "invalid-type", title: "AQI", message: "Alert", createdAt: "2026-11-28T10:00:00Z", read: false },
      { id: "n2", type: "aqi", title: "Bad", message: "Alert", createdAt: "not-a-date", read: false }
    ]);
    assert.equal(loadNotifications().length, 1);
    assert.equal(loadNotifications()[0].type, "aqi");

    saveIndoorChecklist(["ventilation", "bad-id", "ventilation"]);
    assert.deepEqual(loadIndoorChecklist(), ["ventilation"]);

    saveSettings({
      profile: { name: "<b>Riya</b>", email: "riya@example.com" },
      location: { city: "Calcutta", country: "Wrong", useCurrentLocation: false },
      health: { sensitivity: "high", outdoorActivity: "bad", sensitiveGroup: true },
      notifications: { alertThreshold: 999 },
      appearance: { theme: "dark", temperatureUnit: "kelvin", reducedMotion: true }
    });
    const loadedSettings = loadSettings();
    assert.equal(loadedSettings.location.city, "Kolkata");
    assert.equal(loadedSettings.health.sensitivity, "high");
    assert.equal(loadedSettings.health.outdoorActivity, "moderate");
    assert.equal(loadedSettings.appearance.theme, "dark");
    assert.equal(loadedSettings.appearance.temperatureUnit, "celsius");
    assert.equal(loadedSettings.appearance.reducedMotion, true);

    saveAiPreferencesConsent(true);
    assert.equal(store.get("airwise_ai_consent_v1"), "true");
    assert.equal(loadAiPreferencesConsent(), true);

    const normMeta = normalizeNotificationEngineMeta({
      "__proto__": { x: 1 },
      "cooldown:aqi:delhi:gt-200": 1700000000000,
      "daily:delhi": "2026-11-28",
      "bad": 123
    });
    assert.deepEqual(Object.keys(normMeta), ["cooldown:aqi:delhi:gt-200", "daily:delhi"]);
  } finally {
    globalThis.localStorage = originalLS;
  }
});

test("backup import validates before writing, rejects bad schemas without mutating data, and resets AI consent", () => {
  const { mock } = installMockLocalStorage({
    airwise_settings_v1: JSON.stringify({
      ...getDefaultSettings(),
      location: { city: "Delhi", country: "India", useCurrentLocation: false }
    }),
    airwise_planner_v1: JSON.stringify([
      { id: "existing-1", title: "Existing Walk", type: "walking", time: "07:00", duration: 30, completed: false }
    ]),
    airwise_ai_consent_v1: "true"
  });

  // Unsupported schema version / bad entry must fail BEFORE touching existing storage
  const badPlannerBackup = JSON.stringify({
    application: "AirWise AI",
    version: "99.0.0",
    data: {
      airwise_planner_v1: [{ id: 123, title: "Bad" }]
    }
  });
  const failed = importApplicationData(badPlannerBackup, mock);
  assert.equal(failed.success, false);
  assert.equal(failed.rolledBack, false);
  assert.match(mock.getItem("airwise_settings_v1"), /Delhi/);
  assert.match(mock.getItem("airwise_planner_v1"), /Existing Walk/);
  assert.equal(mock.getItem("airwise_ai_consent_v1"), "true");

  // Even if backup attempts to smuggle airwise_ai_consent_v1: true, consent MUST be disabled after restore
  const exported = buildExportBackup(mock);
  exported.data.airwise_ai_consent_v1 = true;
  const restored = importApplicationData(JSON.stringify(exported), mock);
  assert.equal(restored.success, true);
  assert.equal(restored.consentReset, true);
  assert.equal(mock.getItem("airwise_ai_consent_v1"), "false");

  // Oversized backup (> 2 MB) rejected before parsing
  const oversized = JSON.stringify({
    application: "AirWise AI",
    data: { airwise_settings_v1: { profile: { name: "x".repeat(2 * 1024 * 1024 + 50) } } }
  });
  assert.equal(validateBackupPayload(oversized).valid, false);
  assert.equal(normalizeActivities(null).length, 0);
  assert.equal(normalizeNotifications(null).length, 0);
  assert.equal(normalizeConversationList(null).length, 0);
  assert.equal(normalizeIndoorChecklist(null).length, 0);
  assert.equal(normalizeEcoProgress(null).journeys.length, 0);
  assert.equal(normalizeSettings(null).location.city, "Kolkata");
});
