import { dateRanges } from "../data/analyticsData.js";

import {
  AQI_CATEGORIES,
  getAQICategory
} from "./aqi.js";
import { sanitizeCsvCell } from "./markdownSafety.js";

export function filterHistoricalData(
  records,
  rangeId
) {
  const range = dateRanges.find(
    item => item.id === rangeId
  );

  return records.slice(-(range?.hours || 168));
}

export function calculateAQIStatistics(records) {
  const values = records
    .map(record => record.aqi)
    .filter(Number.isFinite);

  if (values.length === 0) {
    return {
      average: null,
      minimum: null,
      maximum: null,
      goodHours: 0,
      totalHours: 0
    };
  }

  return {
    average: Math.round(
      values.reduce((sum, value) => sum + value, 0)
      / values.length
    ),

    minimum: Math.min(...values),

    maximum: Math.max(...values),

    goodHours: values.filter(
      value => value >= 0 && value <= 50
    ).length,

    totalHours: values.length
  };
}

export function calculateAQIDistribution(records) {
  return AQI_CATEGORIES.map(category => {
    const count = records.filter(
      record =>
        record.aqi >= category.min &&
        record.aqi <= category.max
    ).length;

    return {
      name: category.label,
      count,
      color: category.color,

      percentage: records.length
        ? Number(
            (count / records.length * 100).toFixed(1)
          )
        : 0
    };
  });
}

export function calculatePollutantAverage(
  records,
  pollutantId
) {
  const values = records
    .map(record => record[pollutantId])
    .filter(Number.isFinite);

  if (!values.length) return null;

  return Number(
    (
      values.reduce((sum, value) => sum + value, 0)
      / values.length
    ).toFixed(2)
  );
}

export function calculateHourlyPatterns(records) {
  const buckets = Array.from({ length: 24 }, () => []);

  records.forEach(record => {
    const hour = new Date(record.timestamp).getHours();

    if (hour >= 0 && hour < 24) {
      buckets[hour].push(record);
    }
  });

  return buckets.map((matching, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")}:00`,
    averageAQI:
      calculateAQIStatistics(matching).average
  }));
}

export function getAQISummary(aqi) {
  if (!Number.isFinite(aqi)) {
    return {
      label: "Unavailable",
      color: "#94A3B8"
    };
  }

  return getAQICategory(aqi);
}


export function prepareAQIChartData(
  records,
  rangeId
) {
  if (rangeId === "24h") {
    return records.map(record => ({
      timestamp: record.timestamp,

      label: new Date(
        record.timestamp
      ).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }),

      aqi: record.aqi,
      minimum: record.aqi,
      maximum: record.aqi
    }));
  }

  const groups = new Map();

  records.forEach(record => {
    const date = new Date(record.timestamp);

    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");

    if (!groups.has(key)) {
      groups.set(key, []);
    }

    groups.get(key).push(record);
  });

  return Array.from(
    groups.entries()
  ).map(([_date, items]) => {
    const stats = calculateAQIStatistics(items);

    return {
      timestamp: items[0].timestamp,

      label: new Date(
        items[0].timestamp
      ).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short"
      }),

      aqi: stats.average,
      minimum: stats.minimum,
      maximum: stats.maximum
    };
  });
}

export function formatAnalysisPeriod(records) {
  if (!records.length) {
    return "No records available";
  }

  const options = {
    day: "numeric",
    month: "short",
    year: "numeric"
  };

  const start = new Date(
    records[0].timestamp
  ).toLocaleDateString("en-IN", options);

  const end = new Date(
    records[records.length - 1].timestamp
  ).toLocaleDateString("en-IN", options);

  return start === end
    ? start
    : `${start} – ${end}`;
}



export function preparePollutantChartData(
  records,
  pollutantId,
  rangeId
) {
  if (rangeId === "24h") {
    return records.map(record => ({
      timestamp: record.timestamp,

      label: new Date(
        record.timestamp
      ).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }),

      value: record[pollutantId]
    }));
  }

  const groups = new Map();

  records.forEach(record => {
    const date = new Date(record.timestamp);

    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");

    if (!groups.has(key)) {
      groups.set(key, []);
    }

    groups.get(key).push(record);
  });

  return Array.from(groups.values()).map(items => ({
    timestamp: items[0].timestamp,

    label: new Date(
      items[0].timestamp
    ).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short"
    }),

    value: calculatePollutantAverage(
      items,
      pollutantId
    )
  }));
}


export function exportAnalyticsCSV(records, rangeId) {
  if (!records.length) return false;

  const headers = [
    "Timestamp (UTC)",
    "AQI",
    "PM2.5 (ug/m3)",
    "PM10 (ug/m3)",
    "NO2 (ug/m3)",
    "SO2 (ug/m3)",
    "CO (mg/m3)",
    "O3 (ug/m3)",
    "AQI Category",
    "Data Source"
  ];

  const rows = records.map(record => [
    record.timestamp,
    record.aqi,
    record.pm25,
    record.pm10,
    record.no2,
    record.so2,
    record.co,
    record.o3,
    getAQISummary(record.aqi).label,
    record.isDemo ? "Synthetic Demo Data" : "Unknown"
  ]);

  const escapeCSV = value =>
    `"${sanitizeCsvCell(value).replace(/"/g, '""')}"`;

  const csvContent = [headers, ...rows]
    .map(row => row.map(escapeCSV).join(","))
    .join("\r\n");

  const blob = new Blob(
    ["\uFEFF", csvContent],
    { type: "text/csv;charset=utf-8;" }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  const date = new Date()
    .toISOString()
    .split("T")[0];

  link.href = url;

  link.download =
    `AirWise-AI-Analytics-${rangeId}-${date}.csv`;

  document.body.appendChild(link);

  link.click();

  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return true;
}
