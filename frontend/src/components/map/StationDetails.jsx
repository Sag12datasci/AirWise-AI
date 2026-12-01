import { MapPin, Wind, Activity } from "lucide-react";
import useSettings from "../../hooks/useSettings";
import {
  formatObservedTime,
  getAQICategory,
  getAQICategoryTheme
} from "../../utils/aqi";

export default function StationDetails({ station, metadata = null }) {
  const { resolvedTheme } = useSettings();
  const isDark = resolvedTheme === "dark";

  if (!station) {
    return (
      <section className="station-details-card station-placeholder">
        <MapPin size={36} />
        <h3>Select a location</h3>
        <p>Choose a map marker or location to view its details.</p>
      </section>
    );
  }

  const hasAqi =
    typeof station.aqi === "number" && Number.isFinite(station.aqi);
  const category = getAQICategory(hasAqi ? station.aqi : null);
  const catTheme = getAQICategoryTheme(category, isDark);
  const observedLabel = formatObservedTime(
    station.observed_at || metadata?.observed_at
  );
  const pointTypeLabel =
    station.point_type === "measured_station"
      ? "Official CPCB Station"
      : "CAMS Model Grid Estimate";

  return (
    <section className="station-details-card">
      <div className="section-heading">
        <div>
          <h2>{station.name}</h2>
          <p>{pointTypeLabel}</p>
        </div>
        <MapPin size={22} />
      </div>

      <div
        className="station-detail-hero"
        style={{
          background: catTheme.tintBg,
          color: catTheme.textColor,
          border: `1px solid ${catTheme.borderColor}`
        }}
      >
        <span>Air Quality Index · {category.range}</span>
        <strong>{hasAqi ? station.aqi : "N/A"}</strong>
        <h3>{category.label}</h3>
      </div>

      <div className="station-detail-metrics">
        <div>
          <Wind size={20} />
          <span>PM2.5</span>
          <strong>
            {typeof station.pm25 === "number"
              ? `${station.pm25} µg/m³`
              : "Unavailable"}
          </strong>
        </div>

        <div>
          <Activity size={20} />
          <span>PM10</span>
          <strong>
            {typeof station.pm10 === "number"
              ? `${station.pm10} µg/m³`
              : "Unavailable"}
          </strong>
        </div>
      </div>

      <p className="station-source">
        {station.source || metadata?.source || "Environmental API"} · India CPCB
        {observedLabel ? ` · Updated ${observedLabel}` : ""}
      </p>
    </section>
  );
}
