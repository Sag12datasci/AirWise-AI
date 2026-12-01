import { memo, useMemo } from "react";

import {
  Route,
  MapPin,
  Cloud,
  TrendingDown,
  TrendingUp,
  Leaf
} from "lucide-react";

import {
  calculateTotalImpact
} from "../../utils/ecoUtils";

function ImpactSummary({ journeys }) {
  const impact = useMemo(
    () => calculateTotalImpact(journeys),
    [journeys]
  );

  const positive = impact.totalSaved >= 0;

  const metrics = [
    {
      id: "journeys",
      title: "Recorded Journeys",
      value: impact.totalJourneys,
      unit: "journeys",
      icon: Route
    },
    {
      id: "distance",
      title: "Total Distance",
      value: impact.totalDistance.toFixed(1),
      unit: "km",
      icon: MapPin
    },
    {
      id: "emissions",
      title: "Estimated Emissions",
      value: impact.totalEmissions.toFixed(2),
      unit: "kg CO₂e",
      icon: Cloud
    },
    {
      id: "saved",
      title: positive
        ? "Net Emissions Avoided"
        : "Net Additional Emissions",
      value: Math.abs(impact.totalSaved).toFixed(2),
      unit: "kg CO₂e",
      icon: positive ? TrendingDown : TrendingUp
    }
  ];

  return (
    <section className="eco-card">

      <div className="eco-section-heading">
        <div>
          <h2>Your Environmental Impact</h2>
          <p>Statistics from your recorded journeys</p>
        </div>

        <Leaf size={24} />
      </div>

      <div className="eco-summary-grid">

        {metrics.map(metric => {
          const Icon = metric.icon;

          return (
            <article
              key={metric.id}
              className="eco-summary-card"
            >

              <div className="eco-feature-icon">
                <Icon size={23} />
              </div>

              <span>{metric.title}</span>

              <strong>{metric.value}</strong>

              <span>{metric.unit}</span>

            </article>
          );
        })}

      </div>

      <p className="eco-chart-note">
        All totals are estimates based on recorded
        journeys and illustrative emission factors.
      </p>

    </section>
  );
}

export default memo(ImpactSummary);
