import { Wind, House, CookingPot, Info, RefreshCw } from "lucide-react";
import { getSourceBadgeInfo } from "../../utils/aqi";

export default function VentilationAdvice({
  room,
  outdoorPM25,
  outdoorMetadata = null,
  outdoorLoading = false,
  outdoorError = null,
  onRetryOutdoor = null
}) {
  const hasData =
    !outdoorLoading &&
    Number.isFinite(outdoorPM25) &&
    Number.isFinite(room.pm25);

  const outdoorLower =
    hasData && outdoorPM25 < room.pm25;

  const outdoorBadge = getSourceBadgeInfo(outdoorMetadata);

  return (
    <section className="indoor-advice-card">
      <div className="indoor-section-heading">
        <h2>Smart Ventilation</h2>
        <p>Recommendations for {room.name}</p>
      </div>

      <div className="ventilation-comparison">
        <div>
          <House size={22} />
          <span>Indoor PM2.5 (Demo)</span>
          <strong>{room.pm25} µg/m³</strong>
        </div>

        <div>
          <Wind size={22} />
          <span>
            Outdoor PM2.5 ({outdoorLoading ? "Loading…" : outdoorBadge.label})
          </span>
          <strong>
            {outdoorLoading
              ? "…"
              : hasData
                ? `${outdoorPM25} µg/m³`
                : "Unavailable"}
          </strong>
        </div>
      </div>

      {outdoorError && onRetryOutdoor && (
        <div className="env-status-banner env-status-error" role="alert" style={{ marginBottom: "14px" }}>
          <span className="env-status-message">{outdoorError}</span>
          <button
            type="button"
            className="env-retry-button"
            onClick={onRetryOutdoor}
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      <div className="indoor-advice-item">
        <div className="indoor-advice-icon">
          <Wind size={22} />
        </div>

        <div>
          <h3>
            {!hasData
              ? "Check Outdoor Conditions"
              : outdoorLower
                ? "Consider Ventilation"
                : "Limit Particle Infiltration"}
          </h3>

          <p>
            {!hasData
              ? "Outdoor PM2.5 is currently unavailable. Check verified local air quality before opening windows."
              : outdoorLower
                ? "Outdoor PM2.5 is lower than this room's simulated indoor reading. Consider ventilation after checking other outdoor pollutants."
                : "Outdoor PM2.5 is not lower than this room's simulated indoor reading. Consider filtered ventilation and reducing indoor pollution sources."}
          </p>
        </div>
      </div>

      {room.id === "kitchen" && (
        <div className="indoor-advice-item">
          <div className="indoor-advice-icon">
            <CookingPot size={22} />
          </div>

          <div>
            <h3>Kitchen Exhaust</h3>
            <p>
              Use an exhaust fan that vents outdoors
              while cooking to reduce indoor pollution.
            </p>
          </div>
        </div>
      )}

      <div className="indoor-info-note">
        <Info size={17} />
        <span>
          Indoor room sensors use demonstration data; outdoor PM2.5 uses{" "}
          {outdoorMetadata?.source || "the configured environmental API"}.
          PM2.5 alone cannot determine whether ventilation conditions are safe.
        </span>
      </div>
    </section>
  );
}
