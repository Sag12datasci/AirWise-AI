import { Sun, Clock, Wind } from "lucide-react";

import useSettings from "../../hooks/useSettings";
import { getBestActivityWindow } from "../../utils/plannerUtils";
import { getAQICategory, getAQICategoryTheme } from "../../utils/aqi";

export default function BestActivityWindow({
  forecast = [],
  timeZone = "Asia/Kolkata",
  metadata = null,
  loading = false
}) {
  const { settings, resolvedTheme } = useSettings();
  const isDark = resolvedTheme === "dark";

  if (loading) {
    return (
      <section className="best-window-card">
        Loading lowest predicted AQI window...
      </section>
    );
  }

  const best = getBestActivityWindow(forecast, 3, timeZone);

  if (!best) {
    return (
      <section className="best-window-card">
        Forecast data is currently unavailable to determine an activity window.
      </section>
    );
  }

  const category = getAQICategory(best.averageAQI);
  const catTheme = getAQICategoryTheme(category, isDark);
  const sensitiveUser =
    settings.health.sensitiveGroup || settings.health.sensitivity === "high";
  const basisLabel = metadata?.is_demo
    ? "demonstration fallback hourly data"
    : "model-derived hourly CPCB-style forecasts";

  return (
    <section className="best-window-card">
      <div className="best-window-heading">
        <div className="best-window-icon">
          <Sun size={28} />
        </div>

        <div>
          <h2>Best Activity Window</h2>
          <p>
            Lowest predicted CPCB-style AQI window
            {best.crossesMidnight ? " (crosses midnight)" : ""}
          </p>
        </div>
      </div>

      <div className="best-window-time">
        <Clock size={24} />

        <strong>
          {best.rangeLabel}
        </strong>
      </div>

      <div className="best-window-metrics">
        <div>
          <Wind size={20} />
          <span>Average Predicted AQI</span>
          <strong>{best.averageAQI}</strong>
        </div>

        <div>
          <span>Predicted Range</span>
          <strong>{best.minAQI} – {best.maxAQI}</strong>
        </div>

        <div>
          <span>Category</span>
          <strong style={{ color: catTheme.textColor }}>
            {category.label}
          </strong>
        </div>
      </div>

      <p className="best-window-note">
        Calculated from {best.sampleCount} consecutive hourly forecast timestamps (
        {best.sampleLabels.join(", ")} · {timeZone}) using {basisLabel}. This reflects the
        lowest predicted AQI window, not a guarantee of safe outdoor conditions.
        {sensitiveUser && best.averageAQI > 100
          ? " With extra-cautious preferences enabled, consider shorter or indoor alternatives during this period."
          : ""}
      </p>
    </section>
  );
}
