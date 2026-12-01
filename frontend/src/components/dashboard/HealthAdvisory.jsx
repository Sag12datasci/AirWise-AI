import {
  HeartPulse,
  ShieldCheck,
  Info,
  AlertTriangle,
  AlertOctagon,
  OctagonAlert,
  HelpCircle
} from "lucide-react";
import useSettings from "../../hooks/useSettings";
import { getAQICategory, getAQICategoryTheme } from "../../utils/aqi";
import { buildPersonalizedHealthNote } from "../../utils/healthGuidance";

const advisoryIcons = {
  good: ShieldCheck,
  satisfactory: Info,
  moderate: AlertTriangle,
  poor: AlertTriangle,
  very_poor: AlertOctagon,
  severe: OctagonAlert,
  unavailable: HelpCircle
};

const categoryMessages = {
  Good:
    "Air quality is generally suitable for outdoor activities. Sensitive individuals should still monitor their symptoms.",
  Satisfactory:
    "Air quality is Satisfactory. Most people can continue normal activities, while unusually sensitive individuals should pace exertion.",
  Moderate:
    "Air quality is Moderate. People with lung or heart conditions, children, and older adults should consider reducing prolonged outdoor exertion.",
  Poor:
    "Air quality is Poor. Prolonged outdoor exposure may cause breathing discomfort; consider shorter or lower-intensity outdoor activities.",
  "Very Poor":
    "Air quality is Very Poor. Limit outdoor exertion, keep indoor air filtered if possible, and wear a well-fitting N95 mask outdoors.",
  Severe:
    "Air quality is Severe. Avoid outdoor physical activity, minimize exposure, and follow official public health guidance.",
  Unavailable:
    "Check official local guidance before strenuous outdoor activity while AQI data is unavailable."
};

export default function HealthAdvisory({ data, metadata = null }) {
  const { settings, resolvedTheme } = useSettings();
  const isDark = resolvedTheme === "dark";

  const hasAqi = typeof data?.aqi === "number" && Number.isFinite(data.aqi);
  const category = getAQICategory(hasAqi ? data.aqi : null);
  const theme = getAQICategoryTheme(category, isDark);
  const StatusIcon = advisoryIcons[category.iconType] || HelpCircle;
  const message = categoryMessages[category.label] || categoryMessages.Unavailable;

  const personalizedNote = buildPersonalizedHealthNote({
    aqi: hasAqi ? data.aqi : null,
    sensitivity: settings.health.sensitivity,
    outdoorActivity: settings.health.outdoorActivity,
    sensitiveGroup: settings.health.sensitiveGroup
  });

  const basisLabel = metadata?.is_demo
    ? `Based on demonstration fallback AQI (${category.label})`
    : metadata?.is_live
      ? `Based on measured CPCB station AQI (${category.label})`
      : metadata?.is_estimated
        ? `Based on CAMS model-estimated CPCB-style AQI (${category.label})`
        : "AQI basis unavailable";

  return (
    <section
      className="health-advisory"
      style={{
        background: theme.tintBg,
        borderColor: theme.borderColor
      }}
    >
      <div
        className="advisory-icon"
        style={{
          background: "var(--surface)",
          color: theme.textColor,
          border: `1px solid ${theme.borderColor}`
        }}
      >
        <HeartPulse size={28} aria-hidden="true" />
      </div>

      <div className="advisory-content">
        <h2>Health Advisory · {category.label}</h2>

        <p>{message}</p>

        {personalizedNote && (
          <p className="advisory-personalized" style={{ color: theme.textColor, fontWeight: 600, marginTop: "8px" }}>
            {personalizedNote}
          </p>
        )}

        <div
          className="advisory-status"
          style={{ color: theme.textColor }}
        >
          <StatusIcon size={16} aria-hidden="true" />
          <span>{basisLabel}</span>
        </div>
      </div>
    </section>
  );
}
