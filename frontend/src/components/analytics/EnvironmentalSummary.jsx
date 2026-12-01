
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

import {
  Leaf,
  Route,
  MapPin,
  Cloud,
  ArrowUpRight,
  Info
} from "lucide-react";

import {
  loadEcoProgress
} from "../../utils/ecoStorage";

import {
  calculateTotalImpact
} from "../../utils/ecoUtils";

export default function EnvironmentalSummary() {
  const [journeys, setJourneys] = useState(
    () => loadEcoProgress().journeys
  );

  useEffect(() => {
    function refreshJourneys() {
      setJourneys(loadEcoProgress().journeys);
    }

    refreshJourneys();

    window.addEventListener("storage", refreshJourneys);
    window.addEventListener("focus", refreshJourneys);

    return () => {
      window.removeEventListener("storage", refreshJourneys);
      window.removeEventListener("focus", refreshJourneys);
    };
  }, []);

  const totals = calculateTotalImpact(journeys);

  const metrics = [
    {
      title: totals.totalSaved >= 0
        ? "Net CO₂e Avoided"
        : "Additional CO₂e",
      value: Math.abs(totals.totalSaved).toFixed(2),
      unit: "kg CO₂e",
      icon: Leaf,
      color: totals.totalSaved >= 0
        ? "#65B741"
        : "#E65B50"
    },
    {
      title: "Completed Journeys",
      value: totals.totalJourneys,
      unit: "Journeys",
      icon: Route,
      color: "#0D858C"
    },
    {
      title: "Distance Travelled",
      value: totals.totalDistance.toFixed(1),
      unit: "km",
      icon: MapPin,
      color: "#25B9B1"
    },
    {
      title: "Estimated Emissions",
      value: totals.totalEmissions.toFixed(2),
      unit: "kg CO₂e",
      icon: Cloud,
      color: "#4A6B79"
    }
  ];

  return (
    <section className="analytics-card">

      <div className="analytics-section-heading">

        <div>
          <h2>Environmental Impact Summary</h2>

          <p>
            Track the estimated impact of your
            sustainable lifestyle choices.
          </p>
        </div>

        <Leaf size={24} />

      </div>

      <div className="analytics-impact-period">
        All-time journey records
      </div>

      <div className="analytics-impact-grid">

        {metrics.map(metric => {
          const Icon = metric.icon;

          return (
            <article
              className="analytics-impact-card"
              key={metric.title}
            >

              <div
                className="analytics-impact-icon"
                style={{ color: metric.color }}
              >
                <Icon size={24} />
              </div>

              <span className="analytics-impact-label">
                {metric.title}
              </span>

              <strong className="analytics-impact-value">
                {metric.value}
              </strong>

              <span className="analytics-impact-unit">
                {metric.unit}
              </span>

            </article>
          );
        })}

      </div>

      {journeys.length === 0 && (
        <div className="analytics-impact-empty">

          <Leaf size={32} />

          <h3>No completed journeys yet</h3>

          <p>
            Save a journey from the Eco Impact page
            to start tracking your environmental impact.
          </p>

        </div>
      )}

      <Link
        to="/eco"
        className="analytics-impact-link"
      >
        View Eco Impact
        <ArrowUpRight size={18} />
      </Link>

      <div className="analytics-note">

        <Info size={17} />

        <span>
          Environmental impact is estimated using
          illustrative emission factors, not measured
          emissions. Journey totals are independent
          of the air quality date range filter.
        </span>

      </div>

    </section>
  );
}
