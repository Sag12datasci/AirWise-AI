import { MapPin, ChevronRight } from "lucide-react";
import { getAQICategory } from "../../utils/aqi";

export default function StationList({
  stations,
  selectedStation,
  onStationSelect,
  metadata = null,
  loading = false
}) {
  const locationNoun =
    metadata?.data_type === "measured_station"
      ? "monitoring stations"
      : "model-grid locations";

  return (
    <section className="station-list-card">
      <div className="section-heading">
        <div>
          <h2>Monitoring Locations</h2>
          <p>
            {loading
              ? "Loading locations..."
              : `${stations.length} ${locationNoun} available`}
          </p>
        </div>
        <MapPin size={22} />
      </div>

      <div className="station-list">
        {!loading && stations.length === 0 && (
          <p className="station-empty">
            No matching monitoring stations or model-grid locations available.
          </p>
        )}

        {stations.map(station => {
          const hasAqi =
            typeof station.aqi === "number" && Number.isFinite(station.aqi);
          const category = getAQICategory(station.aqi);
          const isSelected = selectedStation?.id === station.id;
          const isMeasuredStation = station.point_type === "measured_station";

          return (
            <button
              type="button"
              key={station.id}
              aria-pressed={isSelected}
              className={`station-list-item ${
                isSelected
                  ? "station-active"
                  : ""
              }`}
              onClick={() => onStationSelect(station)}
            >
              <div
                className="station-aqi-number"
                style={{
                  background: `${category.color}25`,
                  borderColor: category.color
                }}
              >
                <span className="sr-only">AQI </span>
                {hasAqi ? station.aqi : "N/A"}
              </div>

              <div className="station-list-info">
                <h3>{station.name}</h3>
                <p>
                  {category.label} ·{" "}
                  {isMeasuredStation ? (
                    <>
                      <span className="sr-only">Official CPCB </span>
                      Station
                    </>
                  ) : (
                    <>
                      CAMS Grid<span className="sr-only"> Estimate</span>
                    </>
                  )}
                </p>
              </div>

              <ChevronRight size={18} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
