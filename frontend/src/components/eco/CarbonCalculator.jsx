
import {
  Calculator,
  Leaf,
  TrendingDown,
  TrendingUp,
  Info,
  Save
} from "lucide-react";

import { transportModes } from "../../data/ecoData";

import {
  calculateImpact,
  getTransportMode
} from "../../utils/ecoUtils";

export default function CarbonCalculator({
  distance,
  selectedMode,
  baselineMode,
  onDistanceChange,
  onModeChange,
  onBaselineChange,
  onSaveJourney
}) {
  const validDistance =
    distance !== "" &&
    Number.isFinite(Number(distance)) &&
    Number(distance) >= 0.1 &&
    Number(distance) <= 10000;

  const impact = validDistance
    ? calculateImpact(
        distance,
        selectedMode,
        baselineMode
      )
    : null;

  const baseline = getTransportMode(baselineMode);

  const positiveImpact =
    impact && impact.emissionsSaved >= 0;

  return (
    <section className="eco-card">

      <div className="eco-section-heading">

        <div>
          <h2>Carbon Footprint Calculator</h2>
          <p>Estimate emissions from your journey</p>
        </div>

        <Calculator size={24} />

      </div>

      <div className="carbon-form">

        <label>
          Total Journey Distance (km)

          <input
            id="eco-journey-distance"
            name="journeyDistance"
            type="number"
            min="0.1"
            max="10000"
            step="0.1"
            value={distance}
            onChange={e =>
              onDistanceChange(e.target.value)
            }
          />
        </label>

        <div className="carbon-range">

          <input
            id="eco-journey-distance-slider"
            name="journeyDistanceSlider"
            type="range"
            min="1"
            max="100"
            step="1"
            aria-label="Journey distance slider"
            value={
              Math.min(
                100,
                Math.max(1, Number(distance) || 1)
              )
            }
            onChange={e =>
              onDistanceChange(e.target.value)
            }
          />

          <div className="carbon-range-labels">
            <span>1 km</span>
            <span>50 km</span>
            <span>100 km</span>
          </div>

        </div>

        <div className="carbon-select-grid">

          <label>
            Your Transport Method

            <select
              id="eco-transport-mode"
              name="transportMode"
              value={selectedMode}
              onChange={e =>
                onModeChange(e.target.value)
              }
            >
              {transportModes.map(mode => (
                <option key={mode.id} value={mode.id}>
                  {mode.name}
                </option>
              ))}
            </select>

          </label>

          <label>
            Compare Against

            <select
              id="eco-baseline-mode"
              name="baselineMode"
              value={baselineMode}
              onChange={e =>
                onBaselineChange(e.target.value)
              }
            >
              {transportModes.map(mode => (
                <option key={mode.id} value={mode.id}>
                  {mode.name}
                </option>
              ))}
            </select>

          </label>

        </div>

      </div>

      {impact ? (
        <>

          <div className="carbon-result-grid">

            <div className="carbon-result-card">

              <Leaf size={23} />

              <span>Estimated Emissions</span>

              <strong>
                {impact.emissions.toFixed(2)}
              </strong>

              <span>kg CO₂e</span>

            </div>

            <div
              className={`carbon-result-card ${
                positiveImpact
                  ? "carbon-positive"
                  : "carbon-negative"
              }`}
            >

              {positiveImpact
                ? <TrendingDown size={23} />
                : <TrendingUp size={23} />}

              <span>
                {positiveImpact
                  ? "Estimated Emissions Avoided"
                  : "Additional Emissions"}
              </span>

              <strong>
                {Math.abs(
                  impact.emissionsSaved
                ).toFixed(2)}
              </strong>

              <span>kg CO₂e</span>

            </div>

          </div>

          <div className="carbon-comparison-message">

            {impact.reductionPercentage !== null ? (
              <p>
                <strong>
                  {Math.abs(
                    impact.reductionPercentage
                  ).toFixed(1)}%
                </strong>

                {" "}

                {impact.reductionPercentage === 0
                  ? "difference in"
                  : positiveImpact
                    ? "lower"
                    : "higher"}

                {" estimated emissions compared with "}

                {baseline?.name || "selected baseline"}.
              </p>
            ) : (
              <p>
                Percentage comparison is unavailable
                for a zero-emission baseline.
              </p>
            )}

          </div>

        </>
      ) : (

        <p className="eco-info-note" role="alert">
          Enter a valid distance between
          0.1 and 10,000 km.
        </p>

      )}

      {/* Save completed journey */}

      <button
        type="button"
        className="eco-save-journey"
        disabled={!impact}
        onClick={onSaveJourney}
      >
        <Save size={19} />
        Save Completed Journey
      </button>

      <p className="eco-chart-note">
        Only save journeys you have actually completed.
        Estimates alone are not recorded environmental savings.
      </p>

      {/* Information disclaimer */}

      <div className="eco-info-note">

        <Info size={17} />

        <span>
          Calculations use illustrative emission factors.
          Actual emissions depend on vehicle efficiency,
          occupancy, fuel and electricity sources.
        </span>

      </div>

    </section>
  );
}
