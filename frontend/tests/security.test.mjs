import assert from "node:assert/strict";
import test from "node:test";

import {
  isSafeKatexMarkup,
  sanitizeCsvCell,
  sanitizeMarkdownUrl,
  stripUnsafeControlChars
} from "../src/utils/markdownSafety.js";
import { normalizeConversationList } from "../src/utils/chatStorage.js";
import { normalizeActivities } from "../src/utils/plannerStorage.js";
import { normalizeEcoProgress } from "../src/utils/ecoStorage.js";
import { normalizeIndoorChecklist } from "../src/utils/indoorStorage.js";
import { normalizeNotifications } from "../src/utils/notificationStorage.js";
import {
  evaluateEnvironmentalNotifications,
  normalizeNotificationEngineMeta
} from "../src/utils/notificationEngine.js";
import { validateBackupPayload } from "../src/utils/dataManagement.js";
import {
  applyThemeToDocument,
  getSystemPrefersReducedMotion
} from "../src/utils/theme.js";

test("markdownSafety blocks javascript/data/vbscript URLs and allows strict http/https", () => {
  assert.equal(sanitizeMarkdownUrl("https://open-meteo.com/en/docs"), "https://open-meteo.com/en/docs");
  assert.equal(sanitizeMarkdownUrl("http://127.0.0.1:8000/docs"), "http://127.0.0.1:8000/docs");
  assert.equal(sanitizeMarkdownUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeMarkdownUrl("  JaVaScRiPt:alert(document.cookie)"), null);
  assert.equal(sanitizeMarkdownUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(sanitizeMarkdownUrl("vbscript:msgbox(1)"), null);
  assert.equal(sanitizeMarkdownUrl("https://evil.test/<script>"), null);
  assert.equal(stripUnsafeControlChars("hello\x00world\nok"), "helloworld\nok");
});

test("storage normalizers recover cleanly from corrupted or oversized records", () => {
  const chats = normalizeConversationList([
    null,
    { id: "", messages: [] },
    {
      id: "conv-1",
      title: "Valid Chat",
      createdAt: "not-a-date",
      updatedAt: "2026-11-28T10:00:00Z",
      messages: [
        { role: "system", content: "bad role ignored" },
        { role: "user", content: "Check Kolkata AQI" }
      ]
    }
  ]);
  assert.equal(chats.length, 1);
  assert.equal(chats[0].messages.length, 1);
  assert.equal(chats[0].messages[0].role, "user");
  assert.ok(Number.isFinite(Date.parse(chats[0].createdAt)));

  const activities = normalizeActivities([
    "corrupted",
    { id: "a1", title: "Run", type: "exercise", time: "06:30", duration: 99999, completed: "yes" },
    { id: "", title: "Invalid", type: "walk", time: "07:00" }
  ]);
  assert.equal(activities.length, 1);
  assert.equal(activities[0].duration, 720);
  assert.equal(activities[0].completed, true);

  const eco = normalizeEcoProgress({
    completedChallenges: ["c1", 42, "c1", ""],
    journeys: [
      { id: "j1", transportMode: "metro", distance: 12.345, co2Saved: 1.79 },
      { id: "j2", transportMode: "car", distance: -5 },
      { id: "j3", transportMode: "bus", distance: "bad" }
    ]
  });
  assert.deepEqual(eco.completedChallenges, ["c1"]);
  assert.equal(eco.journeys.length, 1);
  assert.equal(eco.journeys[0].distance, 12.35);

  const notifs = normalizeNotifications([
    { id: "n1", title: "Bad Date", message: "msg", createdAt: "invalid", read: false },
    { id: "n2", title: "Valid", message: "Alert", createdAt: "2026-11-28T09:00:00Z", read: false, type: "unknown" }
  ]);
  assert.equal(notifs.length, 1);
  assert.equal(notifs[0].type, "aqi");
});

test("validateBackupPayload rejects malicious HTML, prototype keys, and bad dates", () => {
  const htmlInjection = JSON.stringify({
    application: "AirWise AI",
    data: {
      airwise_planner_v1: [
        { id: "p1", title: "<img src=x onerror=alert(1)>", type: "walk", time: "07:00", duration: 30 }
      ]
    }
  });
  assert.equal(validateBackupPayload(htmlInjection).valid, false);

  const badDateNotif = JSON.stringify({
    application: "AirWise AI",
    data: {
      airwise_notifications_v1: [
        { id: "n1", title: "Alert", message: "Hi", createdAt: "invalid-date", read: false }
      ]
    }
  });
  assert.equal(validateBackupPayload(badDateNotif).valid, false);
});

test("notification engine accepts fresh Open-Meteo model_estimate and labels estimates accurately", () => {
  const result = evaluateEnvironmentalNotifications({
    city: "Delhi",
    aqiData: {
      city: "Delhi",
      aqi: 235,
      aqi_available: true,
      status: "Poor",
      dominant_pollutant: "PM2.5",
      metadata: {
        is_demo: false,
        is_live: false,
        is_estimated: true,
        is_stale: false,
        data_mode: "estimated",
        data_type: "model_estimate",
        freshness: "fresh",
        source: "Open-Meteo CAMS"
      }
    },
    weatherData: {
      city: "Delhi",
      temperature_c: 29.0,
      wind_speed_kmh: 9.0,
      uv_index: 5,
      weather_code: 1,
      condition: "Mainly Clear",
      metadata: {
        is_demo: false,
        is_live: true,
        is_estimated: false,
        is_stale: false,
        data_mode: "live",
        data_type: "measured_observation",
        freshness: "fresh",
        source: "Open-Meteo Weather"
      }
    },
    preferences: {
      aqiAlerts: true,
      dailySummary: true,
      weatherAlerts: false,
      ecoReminders: false,
      alertThreshold: 200
    },
    temperatureUnit: "celsius",
    existingNotifications: [],
    engineMeta: {},
    nowMs: new Date("2026-11-28T09:00:00Z").getTime(),
    createId: () => "notif-est-1"
  });

  assert.equal(result.generated.length, 2);
  assert.match(result.generated[0].message, /model estimate/i);
  assert.match(result.generated[1].message, /model estimate/i);

  // Demonstration/fallback metadata must still remain suppressed
  const suppressedDemo = evaluateEnvironmentalNotifications({
    city: "Delhi",
    aqiData: {
      city: "Delhi",
      aqi: 310,
      aqi_available: true,
      status: "Very Poor",
      metadata: {
        is_demo: true,
        is_stale: false,
        data_mode: "demonstration",
        data_type: "demonstration",
        freshness: "fallback",
        source: "Demo"
      }
    },
    preferences: { aqiAlerts: true, dailySummary: true, weatherAlerts: true, ecoReminders: false, alertThreshold: 200 },
    existingNotifications: [],
    engineMeta: {},
    createId: () => "demo-ignored"
  });
  assert.equal(suppressedDemo.generated.length, 0);
});

test("XSS, KaTeX markup validation, and CSV formula injection protections", () => {
  assert.equal(isSafeKatexMarkup('<span class="katex">x^2</span>'), true);
  assert.equal(isSafeKatexMarkup('<span onclick="alert(1)">x</span>'), false);
  assert.equal(isSafeKatexMarkup('<script>alert(1)</script>'), false);
  assert.equal(isSafeKatexMarkup('<a href="javascript:alert(1)">x</a>'), false);

  assert.equal(sanitizeCsvCell("=CMD('calc')"), "'=CMD('calc')");
  assert.equal(sanitizeCsvCell("+SUM(A1:A2)"), "'+SUM(A1:A2)");
  assert.equal(sanitizeCsvCell("@IMPORTXML()"), "'@IMPORTXML()");
  assert.equal(sanitizeCsvCell(142), "142");
  assert.equal(sanitizeCsvCell("Satisfactory"), "Satisfactory");
});

test("unicode-escaped prototype pollution backup and corrupted storage meta are rejected", () => {
  const unicodeProtoBackup =
    '{"application":"AirWise AI","data":{"airwise_settings_v1":{"\\u005f\\u005fproto\\u005f\\u005f":{"polluted":true}}}}';
  const validation = validateBackupPayload(unicodeProtoBackup);
  assert.equal(validation.valid, false);

  const normalizedChecklist = normalizeIndoorChecklist([
    "ventilation",
    "ventilation",
    "nonexistent_id",
    123
  ]);
  assert.deepEqual(normalizedChecklist, ["ventilation"]);

  const normalizedMeta = normalizeNotificationEngineMeta({
    "__proto__": { bad: true },
    "cooldown:aqi:kolkata:gt-200": 1700000000000,
    "cooldown:bad": "not-a-number",
    "daily:kolkata": "2026-11-30",
    "daily:bad": "invalid-date",
    "arbitraryKey": "ignored"
  });
  assert.equal(Object.hasOwn(normalizedMeta, "__proto__"), false);
  assert.equal(normalizedMeta["cooldown:aqi:kolkata:gt-200"], 1700000000000);
  assert.equal(normalizedMeta["daily:kolkata"], "2026-11-30");
  assert.equal(normalizedMeta["cooldown:bad"], undefined);
  assert.equal(normalizedMeta["arbitraryKey"], undefined);

  const chatsWithBadMeta = normalizeConversationList([
    {
      id: "c-meta",
      title: "Chat",
      createdAt: "2026-11-30T10:00:00Z",
      updatedAt: "2026-11-30T10:00:00Z",
      messages: [
        {
          role: "assistant",
          content: "AQI is 90.",
          meta: {
            city: "Kolkata",
            isGenerative: true,
            injectedField: "<script>alert(1)</script>"
          }
        }
      ]
    }
  ]);
  assert.equal(chatsWithBadMeta[0].messages[0].meta.city, "Kolkata");
  assert.equal(chatsWithBadMeta[0].messages[0].meta.injectedField, undefined);
});

test("system reduced motion detection and threshold boundary notifications", () => {
  const fakeWin = {
    matchMedia: query => ({
      matches: query === "(prefers-reduced-motion: reduce)"
    })
  };
  assert.equal(getSystemPrefersReducedMotion(fakeWin), true);

  const fakeDoc = { documentElement: { dataset: {}, style: {} } };
  applyThemeToDocument("dark", { reducedMotion: true, doc: fakeDoc });
  assert.equal(fakeDoc.documentElement.dataset.theme, "dark");
  assert.equal(fakeDoc.documentElement.dataset.reducedMotion, "true");

  // Exact threshold boundary (200 == 200) must NOT trigger AQI alert (strict >)
  const atBoundary = evaluateEnvironmentalNotifications({
    city: "Kolkata",
    aqiData: {
      city: "Kolkata",
      aqi: 200,
      aqi_available: true,
      status: "Moderate",
      metadata: {
        is_demo: false,
        is_estimated: true,
        is_stale: false,
        data_mode: "estimated",
        data_type: "model_estimate",
        freshness: "fresh",
        source: "Open-Meteo CAMS"
      }
    },
    preferences: {
      aqiAlerts: true,
      dailySummary: false,
      weatherAlerts: false,
      ecoReminders: false,
      alertThreshold: 200
    },
    existingNotifications: [],
    engineMeta: {}
  });
  assert.equal(atBoundary.generated.length, 0);

  // Above threshold (201 > 200) triggers and flags isEstimated accurately
  const aboveBoundary = evaluateEnvironmentalNotifications({
    city: "Kolkata",
    aqiData: {
      city: "Kolkata",
      aqi: 201,
      aqi_available: true,
      status: "Poor",
      metadata: {
        is_demo: false,
        is_estimated: true,
        is_stale: false,
        data_mode: "estimated",
        data_type: "model_estimate",
        freshness: "fresh",
        source: "Open-Meteo CAMS"
      }
    },
    preferences: {
      aqiAlerts: true,
      dailySummary: false,
      weatherAlerts: false,
      ecoReminders: false,
      alertThreshold: 200
    },
    existingNotifications: [],
    engineMeta: {},
    createId: () => "est-boundary-1"
  });
  assert.equal(aboveBoundary.generated.length, 1);
  assert.equal(aboveBoundary.generated[0].isEstimated, true);
});
