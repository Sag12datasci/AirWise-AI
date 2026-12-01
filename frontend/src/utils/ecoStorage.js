import { calculateImpact } from "./ecoUtils.js";

const STORAGE_KEY = "airwise_eco_progress_v1";
const MAX_CHALLENGES = 50;
const MAX_JOURNEYS = 300;

export function normalizeEcoProgress(parsed) {
  const defaultProgress = {
    completedChallenges: [],
    journeys: []
  };

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return defaultProgress;
  }

  const completedChallenges = Array.isArray(parsed.completedChallenges)
    ? [
        ...new Set(
          parsed.completedChallenges
            .filter(id => typeof id === "string" && id.trim().length > 0)
            .map(id => id.trim().slice(0, 60))
        )
      ].slice(0, MAX_CHALLENGES)
    : [];

  const journeys = [];
  if (Array.isArray(parsed.journeys)) {
    for (const j of parsed.journeys.slice(0, MAX_JOURNEYS)) {
      if (
        !j ||
        typeof j !== "object" ||
        Array.isArray(j) ||
        typeof j.id !== "string" ||
        !j.id.trim() ||
        typeof j.transportMode !== "string" ||
        !j.transportMode.trim() ||
        typeof j.distance !== "number" ||
        !Number.isFinite(j.distance) ||
        j.distance <= 0 ||
        j.distance > 10000
      ) {
        continue;
      }

      const distance = Math.round(j.distance * 100) / 100;
      const transportMode = j.transportMode.trim().slice(0, 40);
      const baselineMode =
        typeof j.baselineMode === "string" && j.baselineMode.trim()
          ? j.baselineMode.trim().slice(0, 40)
          : "car";
      const derived = calculateImpact(distance, transportMode, baselineMode);
      const co2Saved = Number(j.co2Saved);

      const emissions =
        typeof j.emissions === "number" && Number.isFinite(j.emissions) && j.emissions >= 0
          ? Math.round(j.emissions * 10000) / 10000
          : derived
            ? Math.round(derived.emissions * 10000) / 10000
            : 0;
      const baselineEmissions =
        typeof j.baselineEmissions === "number" &&
        Number.isFinite(j.baselineEmissions) &&
        j.baselineEmissions >= 0
          ? Math.round(j.baselineEmissions * 10000) / 10000
          : derived
            ? Math.round(derived.baselineEmissions * 10000) / 10000
            : 0;
      const emissionsSaved =
        typeof j.emissionsSaved === "number" && Number.isFinite(j.emissionsSaved)
          ? Math.round(j.emissionsSaved * 10000) / 10000
          : Number.isFinite(co2Saved) && co2Saved >= 0
            ? Math.round(co2Saved * 10000) / 10000
            : derived
              ? Math.round(derived.emissionsSaved * 10000) / 10000
              : 0;

      const createdAt =
        typeof j.createdAt === "string" && Number.isFinite(Date.parse(j.createdAt))
          ? j.createdAt
          : new Date().toISOString();

      journeys.push({
        id: j.id.slice(0, 80),
        transportMode,
        baselineMode,
        distance,
        emissions,
        baselineEmissions,
        emissionsSaved,
        isDemo: j.isDemo !== undefined ? Boolean(j.isDemo) : true,
        ...(Number.isFinite(co2Saved) && co2Saved >= 0
          ? { co2Saved: Math.round(co2Saved * 1000) / 1000 }
          : {}),
        ...(typeof j.note === "string" ? { note: j.note.slice(0, 160) } : {}),
        createdAt
      });
    }
  }

  return {
    completedChallenges,
    journeys
  };
}

export function loadEcoProgress() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { completedChallenges: [], journeys: [] };
    return normalizeEcoProgress(JSON.parse(stored));
  } catch {
    return { completedChallenges: [], journeys: [] };
  }
}

export function saveEcoProgress(progress) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(normalizeEcoProgress(progress))
    );
    return true;
  } catch {
    return false;
  }
}
