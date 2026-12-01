import { useMemo } from "react";

import {
  Wind,
  TrendingDown,
  TrendingUp,
  Clock
} from "lucide-react";

import {
  calculateAQIStatistics,
  getAQISummary
} from "../../utils/analyticsUtils";

export default function AnalyticsOverview({
  records
}) {
  const stats = useMemo(
    () => calculateAQIStatistics(records),
    [records]
  );

  const averageCategory = getAQISummary(
    stats.average
  );

  const minimumCategory = getAQISummary(
    stats.minimum
  );

  const maximumCategory = getAQISummary(
    stats.maximum
  );

  const metrics = [
    {
      id: "average",
      title: "Average AQI",
      value: stats.average,
      description: averageCategory.label,
      color: averageCategory.color,
      icon: Wind
    },
    {
      id: "minimum",
      title: "Lowest AQI",
      value: stats.minimum,
      description: minimumCategory.label,
      color: minimumCategory.color,
      icon: TrendingDown
    },
    {
      id: "maximum",
      title: "Highest AQI",
      value: stats.maximum,
      description: maximumCategory.label,
      color: maximumCategory.color,
      icon: TrendingUp
    },
    {
      id: "good-hours",
      title: "Good Air Hours",
      value: stats.goodHours,
      description: `Out of ${stats.totalHours} hours`,
      color: "#0D858C",
      icon: Clock
    }
  ];

  return (
    <div className="analytics-overview-grid">

      {metrics.map(metric => {
        const Icon = metric.icon;

        return (
          <article
            className="analytics-metric-card"
            key={metric.id}
          >

            <div className="analytics-metric-icon">
              <Icon size={23} />
            </div>

            <span className="analytics-metric-label">
              {metric.title}
            </span>

            <strong className="analytics-metric-value">
              {metric.value ?? "—"}
            </strong>

            <div className="analytics-metric-status">

              <span
                className="analytics-status-dot"
                style={{ background: metric.color }}
              />

              <span>{metric.description}</span>

            </div>

          </article>
        );
      })}

    </div>
  );
}
