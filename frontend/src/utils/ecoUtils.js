
import { transportModes } from "../data/ecoData.js";

export function getTransportMode(id) {
  return transportModes.find(mode => mode.id === id);
}

export function calculateEmissions(distance, modeId) {
  const mode = getTransportMode(modeId);
  const km = Number(distance);

  if (
    !mode ||
    !Number.isFinite(km) ||
    km < 0
  ) {
    return null;
  }

  return km * mode.emissionFactor;
}

export function calculateImpact(
  distance,
  selectedMode,
  baselineMode = "car"
) {
  const selected = calculateEmissions(
    distance,
    selectedMode
  );

  const baseline = calculateEmissions(
    distance,
    baselineMode
  );

  if (selected === null || baseline === null) {
    return null;
  }

  const saved = baseline - selected;

  const reduction = baseline > 0
    ? (saved / baseline) * 100
    : null;

  return {
    emissions: selected,
    baselineEmissions: baseline,
    emissionsSaved: saved,
    reductionPercentage: reduction
  };
}

export function compareTransportModes(distance) {
  return transportModes
    .map(mode => ({
      ...mode,
      emissions: calculateEmissions(
        distance,
        mode.id
      )
    }))
    .sort((a, b) => a.emissionFactor - b.emissionFactor);
}

export function formatEmissions(value) {
  if (!Number.isFinite(value)) {
    return "Unavailable";
  }

  return `${value.toFixed(2)} kg CO₂e`;
}



export function createJourney(
  distance,
  selectedMode,
  baselineMode
) {
  const km = Number(distance);

  if (
    !Number.isFinite(km) ||
    km < 0.1 ||
    km > 10000
  ) {
    return null;
  }

  const impact = calculateImpact(
    km,
    selectedMode,
    baselineMode
  );

  if (!impact) return null;

  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    distance: km,
    transportMode: selectedMode,
    baselineMode,
    emissions: impact.emissions,
    baselineEmissions: impact.baselineEmissions,
    emissionsSaved: impact.emissionsSaved,
    isDemo: true
  };
}

export function calculateTotalImpact(journeys) {
  if (!Array.isArray(journeys)) {
    return {
      totalJourneys: 0,
      totalDistance: 0,
      totalEmissions: 0,
      totalSaved: 0
    };
  }

  return journeys.reduce(
    (total, journey) => {
      const distance = Number(journey?.distance);
      const emissions = Number(journey?.emissions);
      const saved = Number(journey?.emissionsSaved ?? journey?.co2Saved);

      return {
        totalJourneys: total.totalJourneys + 1,
        totalDistance:
          total.totalDistance + (Number.isFinite(distance) ? distance : 0),
        totalEmissions:
          total.totalEmissions + (Number.isFinite(emissions) ? emissions : 0),
        totalSaved:
          total.totalSaved + (Number.isFinite(saved) ? saved : 0)
      };
    },
    {
      totalJourneys: 0,
      totalDistance: 0,
      totalEmissions: 0,
      totalSaved: 0
    }
  );
}

export function formatJourneyDate(date) {
  return new Date(date).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}
