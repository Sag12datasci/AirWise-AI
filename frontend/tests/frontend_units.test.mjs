import assert from "node:assert/strict";
import test from "node:test";

import {
  ApiError,
  checkBackendHealth,
  fetchAqiForecast,
  fetchAqiMap,
  fetchCurrentAqi,
  fetchCurrentWeather,
  fetchLocations,
  fetchAssistantInsight,
  sendAssistantMessage
} from "../src/services/apiClient.js";
import { buildChatRequestPayload } from "../src/services/assistantService.js";
import {
  calculateAQIDistribution,
  calculateAQIStatistics,
  calculateHourlyPatterns,
  calculatePollutantAverage,
  exportAnalyticsCSV,
  filterHistoricalData,
  formatAnalysisPeriod,
  getAQISummary,
  prepareAQIChartData,
  preparePollutantChartData
} from "../src/utils/analyticsUtils.js";
import {
  AQI_CATEGORIES,
  UNAVAILABLE_AQI_CATEGORY,
  formatObservedTime,
  getAQICategory
} from "../src/utils/aqi.js";
import {
  calculateEmissions,
  calculateImpact,
  calculateTotalImpact,
  compareTransportModes,
  createJourney,
  formatEmissions
} from "../src/utils/ecoUtils.js";
import { getRoomMetrics } from "../src/utils/indoorUtils.js";
import {
  formatTime,
  getAQIAtTime,
  getBestActivityWindow,
  sortActivities
} from "../src/utils/plannerUtils.js";
import { transportModes } from "../src/data/ecoData.js";
import { indoorData } from "../src/data/indoorData.js";

test("apiClient handles all endpoints, Retry-After HTTP errors, malformed JSON, timeouts, and aborts", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];

  try {
    globalThis.fetch = async (url, init) => {
      requests.push({ url, init });
      return {
        ok: true,
        status: 200,
        headers: { get: name => (name.toLowerCase() === "content-type" ? "application/json" : null) },
        json: async () => ({ ok: true, url })
      };
    };

    await checkBackendHealth();
    await fetchLocations();
    await fetchCurrentAqi("Delhi");
    await fetchAqiForecast("Kolkata", 24);
    await fetchCurrentWeather("Mumbai");
    await fetchAqiMap("Chennai");
    await sendAssistantMessage({ message: "Hi", city: "Kolkata" });
    await fetchAssistantInsight("Kolkata", { refresh: true });

    assert.equal(requests.length, 8);
    assert.match(requests[0].url, /\/api\/v1\/health$/);
    assert.match(requests[2].url, /\/api\/v1\/aqi\/current\?city=Delhi$/);
    assert.match(requests[3].url, /\/api\/v1\/aqi\/forecast\?city=Kolkata&hours=24$/);
    assert.equal(requests[6].init.method, "POST");
    assert.match(requests[7].url, /refresh=true/);

    // HTTP 429 with Retry-After header and structured error
    globalThis.fetch = async () => ({
      ok: false,
      status: 429,
      headers: {
        get: name => {
          if (name.toLowerCase() === "content-type") return "application/json";
          if (name.toLowerCase() === "retry-after") return "42";
          return null;
        }
      },
      json: async () => ({
        error: { code: "RATE_LIMIT_EXCEEDED", message: "Slow down", details: ["wait"] }
      })
    });
    await assert.rejects(
      () => fetchCurrentAqi("Kolkata"),
      err =>
        err instanceof ApiError &&
        err.status === 429 &&
        err.code === "RATE_LIMIT_EXCEEDED" &&
        err.retryAfter === 42
    );

    // Malformed JSON response
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => {
        throw new SyntaxError("Unexpected token");
      }
    });
    await assert.rejects(
      () => fetchLocations(),
      err => err instanceof ApiError && err.code === "INVALID_RESPONSE"
    );

    // Network failure
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    await assert.rejects(
      () => fetchLocations(),
      err => err instanceof ApiError && err.code === "NETWORK_ERROR"
    );

    // External AbortController cancellation
    globalThis.fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        if (init.signal.aborted) {
          const e = new Error("Aborted");
          e.name = "AbortError";
          reject(e);
        }
      });
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      () => fetchLocations({ signal: controller.signal }),
      err => err instanceof ApiError && err.code === "REQUEST_CANCELLED"
    );

    // Request timeout
    globalThis.fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          const e = new Error("Aborted");
          e.name = "AbortError";
          reject(e);
        });
      });
    await assert.rejects(
      () => fetchLocations({ timeoutMs: 15 }),
      err => err instanceof ApiError && err.code === "REQUEST_TIMEOUT"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("assistantService buildChatRequestPayload bounds history, strips welcome/error turns, and checks consent", () => {
  const history = [
    { id: "welcome", role: "assistant", content: "Welcome!" },
    { id: "err-1", role: "assistant", content: "Failed", isError: true },
    ...Array.from({ length: 12 }, (_, idx) => ({
      id: `m-${idx}`,
      role: idx % 2 === 0 ? "user" : "assistant",
      content: `Turn ${idx} ${"x".repeat(1400)}`
    }))
  ];

  const payload = buildChatRequestPayload({
    message: "  Should I jog?  ",
    city: "Kolkata",
    history,
    conversationId: "../bad/id",
    preferencesConsent: true,
    healthPreferences: { sensitivity: "high", outdoorActivity: "low", sensitiveGroup: true },
    temperatureUnit: "fahrenheit"
  });

  assert.equal(payload.message, "Should I jog?");
  assert.equal(payload.history.length, 8);
  assert.equal(payload.history[0].content.length, 1200);
  assert.equal(payload.conversation_id, undefined);
  assert.equal(payload.sensitivity, "high");
  assert.equal(payload.temperature_unit, "fahrenheit");
});

test("ecoUtils transport factors and emission calculations match backend illustrative factors", () => {
  const expectedFactors = {
    walking: 0,
    cycling: 0,
    metro: 0.035,
    bus: 0.065,
    "electric-car": 0.09,
    motorcycle: 0.11,
    car: 0.18
  };
  assert.equal(transportModes.length, 7);
  for (const [id, factor] of Object.entries(expectedFactors)) {
    assert.equal(calculateEmissions(10, id), 10 * factor);
  }

  assert.equal(calculateEmissions(-5, "car"), null);
  assert.equal(calculateEmissions(10, "jetpack"), null);
  assert.equal(formatEmissions(Number.NaN), "Unavailable");
  assert.equal(formatEmissions(1.45), "1.45 kg CO₂e");

  const metroVsCar = calculateImpact(10, "metro", "car");
  assert.ok(metroVsCar);
  assert.equal(Number(metroVsCar.emissions.toFixed(2)), 0.35);
  assert.equal(Number(metroVsCar.baselineEmissions.toFixed(2)), 1.8);
  assert.equal(Number(metroVsCar.emissionsSaved.toFixed(2)), 1.45);

  const sorted = compareTransportModes(10);
  assert.equal(sorted[0].emissionFactor, 0);
  assert.equal(sorted[sorted.length - 1].id, "car");

  assert.equal(createJourney(0.05, "metro", "car"), null);
  assert.equal(createJourney(10001, "metro", "car"), null);
  const j = createJourney(10, "walking", "car");
  assert.ok(j && j.isDemo === true && Math.abs(j.emissionsSaved - 1.8) < 1e-12);

  const totals = calculateTotalImpact([j]);
  assert.equal(totals.totalJourneys, 1);
  assert.equal(totals.totalDistance, 10);
  assert.ok(Math.abs(totals.totalSaved - 1.8) < 1e-12);
});

test("plannerUtils computes lowest predicted 3-hr window, matches hours, and sorts activities", () => {
  assert.equal(formatTime("00:05"), "12:05 AM");
  assert.equal(formatTime("14:30"), "2:30 PM");

  const forecast = [
    { time: "22:00", timestamp: "2026-11-30T16:30:00Z", date: "2026-11-30", aqi: 120 },
    { time: "23:00", timestamp: "2026-11-30T17:30:00Z", date: "2026-11-30", aqi: 90 },
    { time: "00:00", timestamp: "2026-11-30T18:30:00Z", date: "2026-12-01", aqi: 60 },
    { time: "01:00", timestamp: "2026-11-30T19:30:00Z", date: "2026-12-01", aqi: 60 },
    { time: "02:00", timestamp: "2026-11-30T20:30:00Z", date: "2026-12-01", aqi: 90 }
  ];
  const best = getBestActivityWindow(forecast, 3, "Asia/Kolkata");
  assert.ok(best);
  assert.equal(best.averageAQI, 70);
  assert.equal(best.minAQI, 60);
  assert.equal(best.maxAQI, 90);
  assert.equal(best.crossesMidnight, true);

  assert.equal(getBestActivityWindow([{ time: "06:00", aqi: null }, { time: "07:00", aqi: 50 }, { time: "08:00", aqi: 50 }], 3), null);
  assert.equal(getBestActivityWindow([], 3), null);

  const atMidnight = getAQIAtTime("00:00", forecast, "Asia/Kolkata");
  assert.ok(atMidnight);
  assert.equal(atMidnight.aqi, 60);

  const sorted = sortActivities([
    { id: "2", time: "18:00" },
    { id: "1", time: "06:30" }
  ]);
  assert.deepEqual(sorted.map(a => a.id), ["1", "2"]);
});

test("analyticsUtils aggregates ranges, distribution, chart series, and sanitizes CSV export", () => {
  const sampleRecords = Array.from({ length: 48 }, (_, i) => ({
    timestamp: new Date(Date.UTC(2026, 10, 28, i, 0, 0)).toISOString(),
    aqi: i < 24 ? 40 : 120,
    pm25: i < 24 ? 22 : 68,
    pm10: 55,
    no2: 30,
    so2: 12,
    co: 0.8,
    o3: 45,
    isDemo: true
  }));

  const last24 = filterHistoricalData(sampleRecords, "24h");
  assert.equal(last24.length, 24);

  const stats = calculateAQIStatistics(sampleRecords);
  assert.equal(stats.average, 80);
  assert.equal(stats.minimum, 40);
  assert.equal(stats.maximum, 120);
  assert.equal(stats.goodHours, 24);
  assert.equal(stats.totalHours, 48);

  assert.equal(calculateAQIStatistics([]).average, null);
  assert.equal(getAQISummary(null).label, "Unavailable");

  const dist = calculateAQIDistribution(sampleRecords);
  assert.equal(dist.find(d => d.name === "Good").count, 24);
  assert.equal(dist.find(d => d.name === "Moderate").count, 24);
  assert.equal(calculatePollutantAverage(sampleRecords, "pm25"), 45);
  assert.equal(calculateHourlyPatterns(sampleRecords).length, 24);
  assert.equal(prepareAQIChartData(last24, "24h").length, 24);
  assert.ok(preparePollutantChartData(sampleRecords, "pm25", "7d").length >= 2);
  assert.equal(formatAnalysisPeriod([]), "No records available");

  // Inject formula-like timestamp cell to verify CSV sanitization
  const maliciousRecord = { ...sampleRecords[0], timestamp: "=CMD('calc')" };

  // Test exportAnalyticsCSV in mocked DOM environment
  const originalDoc = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalBlob = globalThis.Blob;
  let capturedBlobParts = null;
  let clicked = false;

  try {
    globalThis.Blob = class MockBlob {
      constructor(parts, opts) {
        this.parts = parts;
        this.opts = opts;
        capturedBlobParts = parts;
      }
    };
    URL.createObjectURL = () => "blob:mock-csv";
    URL.revokeObjectURL = () => {};
    globalThis.document = {
      body: {
        appendChild() {},
        removeChild() {}
      },
      createElement() {
        return {
          click() {
            clicked = true;
          }
        };
      }
    };

    assert.equal(exportAnalyticsCSV([], "7d"), false);
    assert.equal(exportAnalyticsCSV(last24, "24h"), true);
    assert.equal(clicked, true);
    const csvText = capturedBlobParts.join("");
    assert.match(csvText, /Synthetic Demo Data/);

    // Verify formula injection neutralization on malicious record
    exportAnalyticsCSV([maliciousRecord], "24h");
    assert.match(capturedBlobParts.join(""), /"'=CMD\('calc'\)"/);
  } finally {
    globalThis.document = originalDoc;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    globalThis.Blob = originalBlob;
  }
});

test("indoorUtils and aqi helpers handle room metrics, categories, and timestamps", () => {
  const living = indoorData.rooms.find(r => r.id === "living");
  const bedroom = indoorData.rooms.find(r => r.id !== "living");
  const livingMetrics = getRoomMetrics(living, indoorData.metrics);
  const bedroomMetrics = getRoomMetrics(bedroom, indoorData.metrics);

  assert.ok(livingMetrics.every(m => m.value !== null));
  assert.ok(bedroomMetrics.some(m => m.value === null));

  assert.equal(getAQICategory(null).label, UNAVAILABLE_AQI_CATEGORY.label);
  assert.equal(getAQICategory(50).label, AQI_CATEGORIES[0].label);
  assert.equal(getAQICategory(450).label, "Severe");
  assert.equal(formatObservedTime(null), null);
  assert.ok(formatObservedTime("2026-11-28T14:00:00Z", "Asia/Kolkata"));
});
