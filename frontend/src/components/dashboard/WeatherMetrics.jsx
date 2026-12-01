import {
  Thermometer,
  Droplets,
  Wind,
  Sun
} from "lucide-react";

import useSettings from "../../hooks/useSettings";
import { getSourceBadgeInfo } from "../../utils/aqi";
import { formatTemperature } from "../../utils/temperature";

export default function WeatherMetrics({
  data,
  metadata = null,
  loading = false
}) {
  const { settings, resolvedTheme } = useSettings();
  const unit = settings.appearance.temperatureUnit;
  const isDark = resolvedTheme === "dark";

  if (!data && !loading) return null;

  const badge = loading ? null : getSourceBadgeInfo(metadata);

  const metrics = [
    {
      label: "Temperature",
      value: loading
        ? "…"
        : formatTemperature(data?.temperature, unit),
      icon: Thermometer,
      color: isDark ? "#FDBA74" : "#E99545",
      background: isDark ? "#3D2A18" : "#FFF0DE"
    },
    {
      label: "Humidity",
      value: loading
        ? "…"
        : typeof data?.humidity === "number"
          ? `${data.humidity}%`
          : "Unavailable",
      icon: Droplets,
      color: isDark ? "#7DD3FC" : "#3498DB",
      background: isDark ? "#1B3344" : "#E1F3FF"
    },
    {
      label: "Wind Speed",
      value: loading
        ? "…"
        : typeof data?.windSpeed === "number"
          ? `${data.windSpeed} km/h`
          : "Unavailable",
      icon: Wind,
      color: isDark ? "#4ED3C6" : "#0D858C",
      background: isDark ? "#1F444A" : "#DDF7F1"
    },
    {
      label: "UV Index",
      value: loading
        ? "…"
        : typeof data?.uvIndex === "number"
          ? data.uvIndex
          : "Unavailable",
      icon: Sun,
      color: isDark ? "#FCD34D" : "#C58C16",
      background: isDark ? "#382E12" : "#FFF5D6"
    }
  ];

  return (
    <section aria-label="Weather metrics">
      <div className="weather-grid">
        {metrics.map(({
          label,
          value,
          icon: Icon,
          color,
          background
        }) => (
          <article className="weather-card" key={label}>
            <div
              className="metric-icon"
              style={{ color, background }}
            >
              <Icon size={23} />
            </div>

            <div>
              <p className="metric-label">
                {label}
                {label === "Temperature" && data?.condition && !loading
                  ? ` · ${data.condition}`
                  : ""}
              </p>
              <h3 className="metric-value">{value}</h3>
            </div>
          </article>
        ))}
      </div>

      {badge && metadata && (
        <p className="env-source-meta" style={{ marginTop: "10px" }}>
          <span>Weather: {badge.label}</span>
          <span>·</span>
          <span>{metadata.source}</span>
        </p>
      )}
    </section>
  );
}
