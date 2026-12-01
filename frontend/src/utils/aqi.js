export const AQI_CATEGORIES = [
  {
    label: "Good",
    min: 0,
    max: 50,
    range: "0–50",
    color: "#65B741",
    tintBg: "#EBF6E5",
    textColor: "#25581A",
    borderColor: "#B7DFAA",
    darkTintBg: "#1A3521",
    darkTextColor: "#A6E88A",
    darkBorderColor: "#3D7336",
    severityLevel: "Minimal Impact",
    iconType: "good"
  },
  {
    label: "Satisfactory",
    min: 51,
    max: 100,
    range: "51–100",
    color: "#A3C853",
    tintBg: "#F2F8E6",
    textColor: "#3A5714",
    borderColor: "#CBE0A1",
    darkTintBg: "#253618",
    darkTextColor: "#CBE885",
    darkBorderColor: "#536E28",
    severityLevel: "Minor Discomfort (Sensitive)",
    iconType: "satisfactory"
  },
  {
    label: "Moderate",
    min: 101,
    max: 200,
    range: "101–200",
    color: "#E8C547",
    tintBg: "#FDF6DF",
    textColor: "#6B5208",
    borderColor: "#EDD88D",
    darkTintBg: "#382E12",
    darkTextColor: "#F9DF7E",
    darkBorderColor: "#756022",
    severityLevel: "Breathing Discomfort (Sensitive)",
    iconType: "moderate"
  },
  {
    label: "Poor",
    min: 201,
    max: 300,
    range: "201–300",
    color: "#F39C42",
    tintBg: "#FEF2E6",
    textColor: "#8A4608",
    borderColor: "#F5C48E",
    darkTintBg: "#3D2614",
    darkTextColor: "#FDBA74",
    darkBorderColor: "#804B20",
    severityLevel: "Discomfort on Prolonged Exposure",
    iconType: "poor"
  },
  {
    label: "Very Poor",
    min: 301,
    max: 400,
    range: "301–400",
    color: "#E65B50",
    tintBg: "#FDECEC",
    textColor: "#99211B",
    borderColor: "#F1A6A0",
    darkTintBg: "#3F1C1E",
    darkTextColor: "#FCA5A5",
    darkBorderColor: "#84363A",
    severityLevel: "Respiratory Illness Risk",
    iconType: "very_poor"
  },
  {
    label: "Severe",
    min: 401,
    max: 500,
    range: "401–500",
    color: "#982C45",
    tintBg: "#F7E6EA",
    textColor: "#731A2F",
    borderColor: "#D89AA8",
    darkTintBg: "#3C1925",
    darkTextColor: "#F9A8B8",
    darkBorderColor: "#84344B",
    severityLevel: "Serious Health Risk",
    iconType: "severe"
  }
];

export const UNAVAILABLE_AQI_CATEGORY = {
  label: "Unavailable",
  min: -1,
  max: -1,
  range: "N/A",
  color: "#94A3B8",
  tintBg: "#F1F5F9",
  textColor: "#334155",
  borderColor: "#CBD5E1",
  darkTintBg: "#1E2F36",
  darkTextColor: "#CBD5E1",
  darkBorderColor: "#475569",
  severityLevel: "Data Unavailable",
  iconType: "unavailable"
};

export function getAQICategoryTheme(category, isDark = false) {
  const item = category || UNAVAILABLE_AQI_CATEGORY;
  if (!isDark) {
    return {
      tintBg: item.tintBg,
      textColor: item.textColor,
      borderColor: item.borderColor
    };
  }
  return {
    tintBg: item.darkTintBg || item.tintBg,
    textColor: item.darkTextColor || item.textColor,
    borderColor: item.darkBorderColor || item.borderColor
  };
}

export function getAQICategory(aqi) {
  if (aqi === null || aqi === undefined || typeof aqi !== "number" || !Number.isFinite(aqi)) {
    return UNAVAILABLE_AQI_CATEGORY;
  }

  return (
    AQI_CATEGORIES.find(
      category => aqi >= category.min && aqi <= category.max
    ) || UNAVAILABLE_AQI_CATEGORY
  );
}

export function getAQIColor(aqi) {
  return getAQICategory(aqi).color;
}

export function getAQIStatus(aqi) {
  return getAQICategory(aqi).label;
}

export function getSourceBadgeInfo(metadata) {
  if (!metadata) {
    return {
      label: "Unavailable",
      tone: "warning"
    };
  }

  if (metadata.is_demo || metadata.data_mode === "demonstration") {
    return {
      label: "Demo Fallback",
      tone: "warning"
    };
  }

  if (metadata.is_stale || metadata.data_mode === "stale") {
    return {
      label: "Stale Cache",
      tone: "warning"
    };
  }

  if (metadata.data_mode === "unavailable") {
    return {
      label: "Unavailable",
      tone: "error"
    };
  }

  if (metadata.data_type === "measured_station" || metadata.is_live) {
    return {
      label: metadata.source?.includes("CPCB") ? "Live · CPCB Station" : "Live Data",
      tone: "live"
    };
  }

  if (metadata.data_type === "model_grid") {
    return {
      label: "Model Grid · CAMS",
      tone: "estimated"
    };
  }

  if (metadata.data_type === "model_forecast" || metadata.data_mode === "forecast") {
    return {
      label: "Forecast · Open-Meteo CAMS",
      tone: "estimated"
    };
  }

  if (metadata.is_estimated || metadata.data_mode === "estimated") {
    if (metadata.source?.includes("Weather")) {
      return {
        label: "Model Weather · Open-Meteo",
        tone: "estimated"
      };
    }
    return {
      label: "Estimated · Open-Meteo CAMS",
      tone: "estimated"
    };
  }

  return {
    label: metadata.source || "Environmental Data",
    tone: "estimated"
  };
}

export function formatObservedTime(isoTimestamp, timeZone = "Asia/Kolkata") {
  if (!isoTimestamp) return null;
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return null;

  return parsed.toLocaleString("en-IN", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}
