import { MapPin, CalendarDays } from "lucide-react";
import { getSourceBadgeInfo } from "../../utils/aqi";

function formatCurrentDate(timeZone = "Asia/Kolkata") {
  return new Date().toLocaleDateString("en-IN", {
    timeZone,
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

export default function PlannerHeader({
  location,
  timeZone = "Asia/Kolkata",
  metadata = null,
  loading = false
}) {
  const todayLabel = formatCurrentDate(timeZone);
  const badge = loading
    ? { label: "Loading...", tone: "estimated" }
    : getSourceBadgeInfo(metadata);

  return (
    <header className="planner-header">
      <div>
        <h1 className="page-heading">
          Smart Daily Planner
        </h1>

        <p className="page-description">
          Plan your day around better air quality.
        </p>
      </div>

      <div className="planner-header-info">
        <span>
          <MapPin size={17} />
          {location}
        </span>

        <span>
          <CalendarDays size={17} />
          {todayLabel} ({timeZone})
        </span>

        <span className={`planner-demo-badge env-badge-${badge.tone}`}>
          {badge.label}
        </span>
      </div>
    </header>
  );
}
