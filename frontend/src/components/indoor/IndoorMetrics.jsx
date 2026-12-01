
import {
  Wind,
  Cloud,
  Leaf,
  FlaskConical,
  Thermometer,
  Droplets
} from "lucide-react";

import useSettings from "../../hooks/useSettings";
import {
  convertTemperature,
  getTemperatureUnitSymbol
} from "../../utils/temperature";

const icons = {
  pm25: Wind,
  pm10: Cloud,
  co2: Leaf,
  voc: FlaskConical,
  temperature: Thermometer,
  humidity: Droplets
};

export default function IndoorMetrics({ metrics }) {
  const { settings } = useSettings();
  const temperatureUnit = settings.appearance.temperatureUnit;

  return (
    <section className="indoor-metrics-section">

      <div className="indoor-section-heading">
        <h2>Indoor Pollutants & Comfort</h2>
        <p>Explore the selected room's sample readings</p>
      </div>

      <div className="indoor-metrics-grid">

        {metrics.map(metric => {
          const Icon = icons[metric.id] || Wind;
          const isTemp = metric.id === "temperature";
          const displayValue =
            isTemp && metric.value !== null
              ? convertTemperature(metric.value, temperatureUnit)
              : metric.value;
          const displayUnit = isTemp
            ? getTemperatureUnitSymbol(temperatureUnit)
            : metric.unit;

          return (
            <article
              className="indoor-metric-card"
              key={metric.id}
            >

              <div className="indoor-metric-icon">
                <Icon size={23} />
              </div>

              <span className="indoor-metric-name">
                {metric.name}
              </span>

              {displayValue !== null ? (
                <div className="indoor-metric-value">
                  <strong>{displayValue}</strong>
                  <span>{displayUnit}</span>
                </div>
              ) : (
                <span className="indoor-unavailable">
                  Unavailable
                </span>
              )}

            </article>
          );
        })}

      </div>

    </section>
  );
}
