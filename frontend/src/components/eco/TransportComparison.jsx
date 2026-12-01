
import {
  Footprints,
  Bike,
  TrainFront,
  Bus,
  BatteryCharging,
  CarFront,
  ChartNoAxesCombined
} from "lucide-react";

import {
  compareTransportModes
} from "../../utils/ecoUtils";

const icons = {
  walking: Footprints,
  cycling: Bike,
  metro: TrainFront,
  bus: Bus,
  "electric-car": BatteryCharging,
  motorcycle: Bike,
  car: CarFront
};

export default function TransportComparison({
  distance,
  selectedMode
}) {
  const km = Number(distance);

  const valid =
    Number.isFinite(km) &&
    km > 0 &&
    km <= 10000;

  const modes = valid
    ? compareTransportModes(km)
    : [];

  const maximum = Math.max(
    0,
    ...modes.map(mode => mode.emissions)
  );

  return (
    <section className="eco-card">

      <div className="eco-section-heading">

        <div>
          <h2>Transport Comparison</h2>

          <p>
            {valid
              ? `Estimated emissions for a ${km} km journey`
              : "Enter a valid journey distance"}
          </p>
        </div>

        <ChartNoAxesCombined size={24} />

      </div>

      <div className="transport-comparison-list">

        {modes.map(mode => {
          const Icon = icons[mode.id] || CarFront;

          const active = selectedMode === mode.id;

          const percentage = maximum > 0
            ? mode.emissions / maximum * 100
            : 0;

          return (
            <div
              key={mode.id}
              className={`transport-comparison-item ${
                active ? "transport-selected" : ""
              }`}
            >

              <div className="transport-comparison-heading">

                <div className="transport-mode-name">
                  <Icon size={20} />

                  <span>{mode.name}</span>

                  {active && (
                    <span className="transport-selected-tag">
                      Selected
                    </span>
                  )}

                </div>

                <strong>
                  {mode.emissions.toFixed(2)} kg
                </strong>

              </div>

              <div
                className="transport-bar-track"
                aria-hidden="true"
              >

                <div
                  style={{
                    width: `${percentage}%`,
                    background: mode.color
                  }}
                />

              </div>

            </div>
          );
        })}

      </div>

      <p className="eco-chart-note">
        Unit: kg CO₂e per journey.
        Walking and cycling represent zero direct
        transport emissions in this simplified model.
      </p>

    </section>
  );
}
