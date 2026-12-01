import {
  MapPin,
  RefreshCw,
  ShieldCheck,
  Info,
  AlertTriangle,
  AlertOctagon,
  OctagonAlert,
  HelpCircle
} from "lucide-react";
import useSettings from "../../hooks/useSettings";
import {
  formatObservedTime,
  getAQICategory,
  getAQICategoryTheme,
  getSourceBadgeInfo,
  AQI_CATEGORIES
} from "../../utils/aqi";

const severityIcons = {
  good: ShieldCheck,
  satisfactory: Info,
  moderate: AlertTriangle,
  poor: AlertTriangle,
  very_poor: AlertOctagon,
  severe: OctagonAlert,
  unavailable: HelpCircle
};

export default function AQIHero({
  data,
  metadata,
  location,
  loading = false,
  error = null,
  onRetry = null
}) {
  const { resolvedTheme } = useSettings();
  const isDark = resolvedTheme === "dark";

  const hasNumericAqi =
    typeof data?.aqi === "number" && Number.isFinite(data.aqi);

  const category = getAQICategory(hasNumericAqi ? data.aqi : null);
  const categoryTheme = getAQICategoryTheme(category, isDark);
  const StatusIcon = severityIcons[category.iconType] || HelpCircle;

  const progress = hasNumericAqi
    ? Math.min(Math.max(data.aqi / 500, 0), 1)
    : 0;

  const badge = loading
    ? { label: "Loading...", tone: "estimated" }
    : getSourceBadgeInfo(metadata);

  const observedLabel = formatObservedTime(
    data?.observed_at || metadata?.observed_at
  );

  return (
    <section className="aqi-hero">
      <div className="aqi-hero-header">
        <div>
          <div className="aqi-location">
            <MapPin size={16} />
            <span>{location}</span>
          </div>

          <h2>Air Quality Index</h2>
        </div>

        <span className={`aqi-demo-label env-badge-${badge.tone}`}>
          {badge.label}
        </span>
      </div>

      <div className="aqi-hero-body">
        <div className="aqi-gauge">
          <svg
            viewBox="0 0 240 150"
            role="img"
            aria-label={
              loading
                ? "Loading India CPCB Air Quality Index gauge"
                : hasNumericAqi
                  ? `India CPCB AQI ${data.aqi}, ${category.label}, range ${category.range}`
                  : "India CPCB AQI unavailable"
            }
          >
            <path
              d="M 20 130 A 100 100 0 0 1 220 130"
              fill="none"
              stroke="var(--gauge-track)"
              strokeWidth="16"
              strokeLinecap="round"
            />

            <path
              d="M 20 130 A 100 100 0 0 1 220 130"
              fill="none"
              stroke={category.color}
              strokeWidth="16"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={`${progress * 100} 100`}
            />
          </svg>

          <div className="aqi-gauge-value">
            <span className="aqi-number">
              {loading ? "…" : hasNumericAqi ? data.aqi : "N/A"}
            </span>

            <span className="aqi-unit">
              INDIA CPCB AQI
            </span>
          </div>
        </div>

        <div className="aqi-summary">
          <div
            className="aqi-status"
            style={{
              background: loading ? "var(--surface-muted)" : categoryTheme.tintBg,
              color: loading ? "var(--text-primary)" : categoryTheme.textColor,
              border: `1px solid ${loading ? "var(--border)" : categoryTheme.borderColor}`
            }}
          >
            <StatusIcon size={18} aria-hidden="true" />
            <span>
              {loading
                ? "Loading Air Quality"
                : `${category.label} Air Quality · ${category.range}`}
            </span>
          </div>

          <h3>Breathe better, live better.</h3>

          <p>
            {loading
              ? "Retrieving latest environmental readings for your selected city."
              : error
                ? error
                : data?.description ||
                  "AQI data is currently unavailable."}
          </p>

          <div className="dominant-pollutant">
            Dominant pollutant:
            <strong>
              {data?.dominantPollutant || "Unavailable"}
            </strong>
          </div>

          {(metadata?.source || observedLabel) && !loading && (
            <div className="env-source-meta">
              {metadata?.source && <span>Source: {metadata.source}</span>}
              {observedLabel && <span>· Updated {observedLabel}</span>}
            </div>
          )}

          {error && onRetry && (
            <div>
              <button
                type="button"
                className="env-retry-button"
                onClick={onRetry}
              >
                <RefreshCw size={15} />
                Retry
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="aqi-scale" aria-label="India CPCB AQI categories and ranges">
        {AQI_CATEGORIES.map(({ label, range, color }) => (
          <div className="aqi-scale-item" key={label}>
            <div style={{ background: color }} aria-hidden="true" />
            <span>{label}</span>
            <small>{range}</small>
          </div>
        ))}
      </div>
    </section>
  );
}
