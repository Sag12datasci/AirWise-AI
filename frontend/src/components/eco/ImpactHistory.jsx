
import {
  History,
  Trash2,
  Route,
  ArrowRight,
  TrendingDown,
  TrendingUp
} from "lucide-react";

import {
  getTransportMode,
  formatJourneyDate
} from "../../utils/ecoUtils";

export default function ImpactHistory({
  journeys,
  onDelete,
  onClear
}) {
  return (
    <section className="eco-card">

      <div className="eco-section-heading">

        <div>
          <h2>Journey History</h2>
          <p>Review your recorded travel choices</p>
        </div>

        <History size={24} />

      </div>

      {journeys.length === 0 ? (

        <div className="eco-empty-history">

          <div className="eco-empty-icon">
            <Route size={36} />
          </div>

          <h3>No journeys recorded yet</h3>

          <p>
            Use the carbon calculator and save a
            completed journey to begin tracking
            your environmental impact.
          </p>

        </div>

      ) : (

        <>

          <div className="eco-history-list">

            {journeys.map(journey => {

              const mode = getTransportMode(
                journey.transportMode
              );

              const baseline = getTransportMode(
                journey.baselineMode
              );

              const positive =
                journey.emissionsSaved >= 0;

              return (
                <article
                  className="eco-history-item"
                  key={journey.id}
                >

                  <div className="eco-history-top">

                    <div className="eco-feature-icon">
                      <Route size={22} />
                    </div>

                    <div className="eco-history-title">

                      <h3>
                        {mode?.name || "Unknown transport"}
                      </h3>

                      <p>
                        {formatJourneyDate(
                          journey.createdAt
                        )}
                      </p>

                    </div>

                    <button
                      type="button"
                      className="eco-delete-button"
                      aria-label="Delete journey"
                      onClick={() => onDelete(journey.id)}
                    >
                      <Trash2 size={18} />
                    </button>

                  </div>

                  <div className="eco-history-comparison">

                    <span>
                      {baseline?.name || "Unknown baseline"}
                    </span>

                    <ArrowRight size={16} />

                    <strong>
                      {mode?.name || "Unknown transport"}
                    </strong>

                  </div>

                  <div className="eco-history-metrics">

                    <div>
                      <span>Distance</span>
                      <strong>
                        {journey.distance.toFixed(1)} km
                      </strong>
                    </div>

                    <div>
                      <span>Emissions</span>
                      <strong>
                        {journey.emissions.toFixed(2)} kg
                      </strong>
                    </div>

                    <div>
                      <span>
                        {positive ? "Avoided" : "Additional"}
                      </span>

                      <strong className={
                        positive
                          ? "eco-history-positive"
                          : "eco-history-negative"
                      }>

                        {positive
                          ? <TrendingDown size={16} />
                          : <TrendingUp size={16} />}

                        {Math.abs(
                          journey.emissionsSaved
                        ).toFixed(2)} kg

                      </strong>

                    </div>

                  </div>

                </article>
              );
            })}

          </div>

          <button
            type="button"
            className="eco-clear-history"
            onClick={onClear}
          >
            <Trash2 size={17} />
            Clear Journey History
          </button>

        </>

      )}

    </section>
  );
}
