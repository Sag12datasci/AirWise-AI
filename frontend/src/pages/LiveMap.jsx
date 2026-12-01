import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import AQIMap from "../components/map/AQIMap";
import MapLegend from "../components/map/MapLegend";
import MapControls from "../components/map/MapControls";
import StationList from "../components/map/StationList";
import StationDetails from "../components/map/StationDetails";
import EnvironmentStatusBanner from "../components/common/EnvironmentStatusBanner";

import useSettings from "../hooks/useSettings";
import { useAqiMapEnvironment } from "../hooks/useEnvironmentData";
import { availableCities } from "../data/settingsData";
import { getAQIStatus, getSourceBadgeInfo } from "../utils/aqi";

import "../styles/map.css";

function getFallbackCenter(cityName) {
  const found = availableCities.find(
    item => item.name.toLowerCase() === cityName.toLowerCase()
  );
  return found ? [found.latitude, found.longitude] : [22.5726, 88.3639];
}

export default function LiveMap() {
  const { settings } = useSettings();
  const { city } = settings.location;
  const [searchParams] = useSearchParams();
  const stationId = searchParams.get("station");

  const {
    data: mapPayload,
    loading,
    error,
    retry
  } = useAqiMapEnvironment(city);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [selectedStation, setSelectedStation] = useState(null);

  const points = mapPayload?.points || [];
  const center = mapPayload?.center || getFallbackCenter(city);
  const zoom = mapPayload?.zoom || 9;
  const metadata = mapPayload?.metadata || null;
  const badge = loading ? null : getSourceBadgeInfo(metadata);

  const filteredStations = points.filter(station => {
    const matchesSearch = station.name
      .toLowerCase()
      .includes(search.trim().toLowerCase());

    const matchesFilter =
      filter === "All" ||
      getAQIStatus(station.aqi) === filter;

    return matchesSearch && matchesFilter;
  });

  const urlMatch = stationId
    ? filteredStations.find(item => String(item.id) === stationId)
    : null;

  const visibleSelection =
    filteredStations.find(station => station.id === selectedStation?.id) ||
    urlMatch ||
    null;

  return (
    <section className="live-map-page">
      <div>
        <h1 className="page-heading">Live AQI Map</h1>

        <p className="page-description">
          Explore air quality around {city}
          {badge ? ` — ${badge.label}` : ""}
        </p>
      </div>

      <EnvironmentStatusBanner
        loading={loading}
        error={error}
        metadata={metadata}
        onRetry={retry}
        loadingText={`Loading map data for ${city}...`}
      />

      <MapControls
        search={search}
        setSearch={setSearch}
        filter={filter}
        setFilter={setFilter}
        totalStations={filteredStations.length}
      />

      <div className="map-wrapper">
        <AQIMap
          stations={filteredStations}
          center={center}
          zoom={zoom}
          selectedStation={visibleSelection}
          onStationSelect={setSelectedStation}
        />
      </div>

      <MapLegend />

      <div className="map-information-grid">
        <StationList
          stations={filteredStations}
          selectedStation={visibleSelection}
          onStationSelect={setSelectedStation}
          metadata={metadata}
          loading={loading}
        />

        <StationDetails
          station={visibleSelection}
          metadata={metadata}
        />
      </div>
    </section>
  );
}
