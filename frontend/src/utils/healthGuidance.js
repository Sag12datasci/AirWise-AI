export function buildPersonalizedHealthNote({
  aqi,
  sensitivity = "general",
  outdoorActivity = "moderate",
  sensitiveGroup = false
}) {
  const hasAqi = typeof aqi === "number" && Number.isFinite(aqi);
  const extraCautious =
    sensitiveGroup || sensitivity === "high" || sensitivity === "moderate";

  if (!hasAqi) {
    return extraCautious
      ? "Extra-cautious preferences active: wait for verified AQI readings before strenuous outdoor activity."
      : null;
  }

  if (extraCautious && aqi > 100) {
    return `Personalized caution (${sensitivity} sensitivity${sensitiveGroup ? ", sensitive group" : ""}): shorten outdoor duration, avoid busy roads, and favor lower-intensity indoor alternatives.`;
  }

  if (outdoorActivity === "high" && aqi > 150) {
    return "High outdoor activity preference noted: consider moving intense workouts indoors or choosing the lowest predicted AQI forecast window.";
  }

  if (extraCautious && aqi > 50) {
    return `Sensitivity preference (${sensitivity}): keep an eye on local changes and pace prolonged exertion if you feel discomfort.`;
  }

  return null;
}
