
import {
  ChartNoAxesCombined,
  MapPin,
  Database
} from "lucide-react";

export default function AnalyticsHeader({
  location,
  isDemo
}) {
  return (
    <header className="analytics-header">
      <div className="analytics-header-top">

        <div>
          <h1 className="page-heading">Analytics</h1>

          <p className="page-description">
            Understand your atmospheric trends.
          </p>
        </div>

        <div className="analytics-header-icon">
          <ChartNoAxesCombined size={28} />
        </div>

      </div>

      <div className="analytics-header-info">

        <span>
          <MapPin size={17} />
          {location}
        </span>

        <span>
          <Database size={17} />
          Historical Analysis
        </span>

        {isDemo && (
          <span className="analytics-demo-badge">
            Demo Data
          </span>
        )}

      </div>
    </header>
  );
}
