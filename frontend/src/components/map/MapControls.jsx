
import { Search, SlidersHorizontal, X } from "lucide-react";
import { AQI_CATEGORIES } from "../../utils/aqi";

export default function MapControls({
  search,
  setSearch,
  filter,
  setFilter,
  totalStations
}) {
  return (
    <section className="map-controls">

      <div className="map-search">
        <Search size={20} />

        <input
          id="map-location-search"
          name="mapSearch"
          type="text"
          placeholder="Search a location..."
          aria-label="Search monitoring locations"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        {search && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setSearch("")}
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className="map-filter">
        <SlidersHorizontal size={18} />

        <select
          id="map-aqi-filter"
          name="aqiFilter"
          aria-label="Filter by AQI category"
          value={filter}
          onChange={e => setFilter(e.target.value)}
        >
          <option value="All">All AQI Levels</option>

          {AQI_CATEGORIES.map(category => (
            <option
              key={category.label}
              value={category.label}
            >
              {category.label}
            </option>
          ))}
        </select>
      </div>

      <span className="station-count">
        {totalStations} locations
      </span>

    </section>
  );
}
