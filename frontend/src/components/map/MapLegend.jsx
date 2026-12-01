import { AQI_CATEGORIES } from "../../utils/aqi";

export default function MapLegend() {
  return (
    <section className="map-legend">
      <h2>Air Quality Index Legend</h2>
      <p>India CPCB AQI Standard</p>

      <div className="map-legend-grid">
        {AQI_CATEGORIES.map((category) => (
          <div
            className="map-legend-item"
            key={category.label}
          >
            <span
              className="map-legend-dot"
              style={{
                background: category.color
              }}
            />

            <div>
              <strong>{category.label}</strong>
              <p>{category.range}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
