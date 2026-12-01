import { Sparkles, ArrowRight, RefreshCw, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";

import { useDashboardInsight } from "../../hooks/useEnvironmentData";
import { formatObservedTime, getAQICategory } from "../../utils/aqi";

function buildLocalFallbackInsight(data, city) {
  const hasAqi = typeof data?.aqi === "number" && Number.isFinite(data.aqi);

  if (!hasAqi) {
    return {
      title: "Today's Air Quality Insight",
      text: `Environmental AQI data for ${city} is currently unavailable. Retry fetching data or consult the assistant for general air quality guidance.`,
      recommendations: []
    };
  }

  const category = getAQICategory(data.aqi);

  if (category.label === "Good") {
    return {
      title: "Favourable Air Quality",
      text: `Current AQI in ${city} (${data.aqi}, ${category.label}) suggests favourable air quality for outdoor activities. Consider walking or cycling for short journeys to reduce your environmental impact.`,
      recommendations: []
    };
  }

  if (category.label === "Satisfactory") {
    return {
      title: "Satisfactory Conditions",
      text: `Air quality in ${city} is ${category.label} (${data.aqi}). Outdoor activities are generally fine, though sensitive groups should stay attentive to local changes.`,
      recommendations: []
    };
  }

  if (category.label === "Moderate") {
    return {
      title: "Moderate Pollution Caution",
      text: `Air quality in ${city} is ${category.label} (${data.aqi}). Sensitive individuals should pace prolonged outdoor exertion and check verified forecast hours before planning strenuous activity.`,
      recommendations: []
    };
  }

  return {
    title: `${category.label} Air Quality Caution`,
    text: `AQI in ${city} is ${data.aqi} (${category.label}). Limit prolonged outdoor exertion, prefer cleaner forecast windows if available, and reduce exposure near heavy traffic.`,
    recommendations: []
  };
}

export default function AIInsight({
  city = "Kolkata",
  data,
  metadata = null
}) {
  const {
    insight: remoteInsight,
    loading,
    error,
    refresh
  } = useDashboardInsight(city);

  const localFallback = buildLocalFallbackInsight(data, city);
  const usingRemote = Boolean(remoteInsight);
  const isGenerative = Boolean(remoteInsight?.is_generative);

  const heading = usingRemote
    ? remoteInsight.title
    : localFallback.title;
  const insightText = usingRemote
    ? remoteInsight.insight
    : localFallback.text;
  const recommendations = usingRemote
    ? remoteInsight.recommendations || []
    : localFallback.recommendations;

  const observedLabel = remoteInsight?.data_timestamp
    ? formatObservedTime(
        remoteInsight.data_timestamp,
        remoteInsight.timezone || "Asia/Kolkata"
      )
    : null;

  const sourceLabel =
    remoteInsight?.data_source || metadata?.source || "Environmental API";

  return (
    <section className="ai-insight-card">
      <div className="ai-insight-header">
        <div className="ai-insight-header-main">
          <div className="ai-insight-icon">
            <Sparkles size={24} />
          </div>

          <div>
            <h2>AirWise Intelligence</h2>
            <p>
              Contextual insight for {city}
              {remoteInsight?.cached ? " · Cached" : ""}
            </p>
          </div>
        </div>

        <div className="ai-insight-actions">
          <span
            className={`insight-mode-badge ${
              isGenerative ? "generative" : "fallback"
            }`}
          >
            {isGenerative ? (
              <>
                <Sparkles size={13} />
                {remoteInsight?.model ? `Gemini · ${remoteInsight.model}` : "Gemini AI"}
              </>
            ) : (
              <>
                <ShieldAlert size={13} />
                Rule-Based Fallback
              </>
            )}
          </span>

          <button
            type="button"
            className="insight-refresh-button"
            onClick={refresh}
            disabled={loading}
            aria-label="Refresh AI insight"
            title="Refresh AI insight"
          >
            <RefreshCw size={15} className={loading ? "env-spinner" : ""} />
            <span>{loading ? "Updating..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      <div className="ai-insight-message">
        <h3>{heading}</h3>
        <p>{insightText}</p>

        {recommendations.length > 0 && (
          <ul className="ai-insight-recommendations">
            {recommendations.map((item, idx) => (
              <li key={`${idx}-${item.slice(0, 16)}`}>{item}</li>
            ))}
          </ul>
        )}
      </div>

      <Link to="/assistant" className="ai-insight-button">
        Ask AirWise AI
        <ArrowRight size={18} />
      </Link>

      <p className="insight-disclaimer">
        {usingRemote
          ? remoteInsight.disclaimer
          : `Rule-based fallback (${sourceLabel})${error ? ` · ${error}` : ""}`}
        {observedLabel ? ` · ${observedLabel}` : ""}
      </p>
    </section>
  );
}
