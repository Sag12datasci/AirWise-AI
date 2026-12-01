export function formatTime(time) {
  if (!time || !time.includes(":")) return time || "";
  const [hours, minutes] = time.split(":").map(Number);

  const period = hours >= 12 ? "PM" : "AM";
  const displayHours = hours % 12 || 12;

  return `${displayHours}:${String(minutes).padStart(2, "0")} ${period}`;
}

export function getCityDateKey(input = new Date(), timeZone = "Asia/Kolkata") {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

export function formatCityDateLabel(input, timeZone = "Asia/Kolkata") {
  if (!input) return null;

  let dateObj;
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    dateObj = new Date(`${input}T12:00:00Z`);
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "UTC",
      day: "numeric",
      month: "short"
    }).format(dateObj);
  }

  dateObj = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(dateObj.getTime())) return null;

  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "numeric",
    month: "short"
  }).format(dateObj);
}

export function formatCityTimeLabel(timestamp, fallbackTime, timeZone = "Asia/Kolkata") {
  if (timestamp) {
    const parsed = new Date(timestamp);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat("en-IN", {
        timeZone,
        hour: "numeric",
        minute: "2-digit",
        hour12: true
      })
        .format(parsed)
        .replace(/\b(am|pm)\b/i, match => match.toUpperCase());
    }
  }
  return formatTime(fallbackTime);
}

export function formatForecastPointLabel(item, timeZone = "Asia/Kolkata") {
  if (!item) return "";
  const timeLabel = formatCityTimeLabel(item.timestamp, item.time, timeZone);
  const dateLabel = item.date
    ? formatCityDateLabel(item.date, timeZone)
    : item.timestamp
      ? formatCityDateLabel(item.timestamp, timeZone)
      : null;

  return dateLabel ? `${dateLabel}, ${timeLabel}` : timeLabel;
}

export function getBestActivityWindow(
  forecast,
  windowSize = 3,
  timeZone = "Asia/Kolkata"
) {
  if (!forecast || forecast.length < windowSize) {
    return null;
  }

  let bestWindow = null;
  let lowestAverage = Infinity;

  for (let i = 0; i <= forecast.length - windowSize; i++) {
    const readings = forecast.slice(i, i + windowSize);
    const hasMissing = readings.some(
      item => typeof item?.aqi !== "number" || !Number.isFinite(item.aqi)
    );
    if (hasMissing) {
      continue;
    }

    const average =
      readings.reduce((sum, item) => sum + item.aqi, 0) / readings.length;

    if (average < lowestAverage) {
      lowestAverage = average;

      const first = readings[0];
      const last = readings[readings.length - 1];

      const startDateKey =
        first.date || (first.timestamp ? getCityDateKey(first.timestamp, timeZone) : null);
      const endDateKey =
        last.date || (last.timestamp ? getCityDateKey(last.timestamp, timeZone) : null);

      const startDateLabel = formatCityDateLabel(startDateKey || first.timestamp, timeZone);
      const endDateLabel = formatCityDateLabel(endDateKey || last.timestamp, timeZone);

      const startTimeLabel = formatCityTimeLabel(first.timestamp, first.time, timeZone);
      const endTimeLabel = formatCityTimeLabel(last.timestamp, last.time, timeZone);

      const crossesMidnight = Boolean(
        startDateKey && endDateKey && startDateKey !== endDateKey
      );

      let rangeLabel = `${startTimeLabel} – ${endTimeLabel}`;
      if (startDateLabel && endDateLabel) {
        rangeLabel = crossesMidnight
          ? `${startDateLabel}, ${startTimeLabel} – ${endDateLabel}, ${endTimeLabel}`
          : `${startDateLabel}, ${startTimeLabel} – ${endTimeLabel}`;
      }

      bestWindow = {
        start: first.time,
        end: last.time,
        startKey: first.timestamp || first.time,
        endKey: last.timestamp || last.time,
        startTimeLabel,
        endTimeLabel,
        startDateLabel,
        endDateLabel,
        crossesMidnight,
        rangeLabel,
        sampleCount: readings.length,
        sampleLabels: readings.map(r => formatCityTimeLabel(r.timestamp, r.time, timeZone)),
        averageAQI: Math.round(average),
        minAQI: Math.min(...readings.map(item => item.aqi)),
        maxAQI: Math.max(...readings.map(item => item.aqi))
      };
    }
  }

  return bestWindow;
}

export function getAQIAtTime(time, forecast, timeZone = "Asia/Kolkata") {
  if (!time || !forecast?.length) return null;

  const targetHour = time.split(":")[0];
  const todayKey = getCityDateKey(new Date(), timeZone);

  const match = forecast.find(item => {
    if (!item?.time) return false;
    if (item.timestamp) {
      const hourStr = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hour: "2-digit",
        hour12: false
      }).format(new Date(item.timestamp));
      return hourStr === targetHour;
    }
    return item.time.split(":")[0] === targetHour;
  });

  if (!match || typeof match.aqi !== "number" || !Number.isFinite(match.aqi)) {
    return null;
  }

  const dateKey =
    match.date || (match.timestamp ? getCityDateKey(match.timestamp, timeZone) : null);

  return {
    aqi: match.aqi,
    dateKey,
    dateLabel: formatCityDateLabel(dateKey || match.timestamp, timeZone),
    timeLabel: formatCityTimeLabel(match.timestamp, match.time, timeZone),
    isNextDay: Boolean(dateKey && todayKey && dateKey > todayKey),
    timestamp: match.timestamp || null
  };
}

export function sortActivities(activities) {
  return [...activities].sort(
    (a, b) => a.time.localeCompare(b.time)
  );
}
