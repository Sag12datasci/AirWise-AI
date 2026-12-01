import { useEffect } from "react";

import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMap
} from "react-leaflet";

import useSettings from "../../hooks/useSettings";
import {
  formatObservedTime,
  getAQIColor,
  getAQIStatus
} from "../../utils/aqi";

import "leaflet/dist/leaflet.css";

function MapController({ center, zoom, selectedStation, reducedMotion }) {
  const map = useMap();
  const centerLat = center?.[0];
  const centerLon = center?.[1];

  useEffect(() => {
    if (
      typeof centerLat === "number" &&
      typeof centerLon === "number"
    ) {
      map.setView([centerLat, centerLon], zoom || 9, {
        animate: !reducedMotion
      });
    }
  }, [centerLat, centerLon, zoom, map, reducedMotion]);

  useEffect(() => {
    if (selectedStation) {
      map.flyTo(
        [
          selectedStation.latitude,
          selectedStation.longitude
        ],
        Math.max(zoom || 9, 11),
        {
          animate: !reducedMotion,
          duration: reducedMotion ? 0 : 0.8
        }
      );
    }
  }, [selectedStation, zoom, map, reducedMotion]);

  return null;
}

export default function AQIMap({
  stations,
  center,
  zoom,
  selectedStation,
  onStationSelect
}) {
  const { reducedMotion } = useSettings();

  return (
    <div role="region" aria-label="Interactive air quality map; use the Monitoring Locations list below for keyboard selection">
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={true}
        className="aqi-leaflet-map"
      >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapController
        center={center}
        zoom={zoom}
        selectedStation={selectedStation}
        reducedMotion={reducedMotion}
      />

      {stations.map(station => {
        const hasAqi =
          typeof station.aqi === "number" && Number.isFinite(station.aqi);
        const typeLabel =
          station.point_type === "measured_station"
            ? "Official CPCB Station"
            : "Open-Meteo CAMS Model Grid";
        const observed = formatObservedTime(station.observed_at);

        return (
          <CircleMarker
            key={station.id}
            center={[
              station.latitude,
              station.longitude
            ]}
            radius={selectedStation?.id === station.id ? 22 : 18}
            pathOptions={{
              color: "#FFFFFF",
              weight: 3,
              fillColor: getAQIColor(station.aqi),
              fillOpacity: 0.9
            }}
            eventHandlers={{
              click: () => onStationSelect(station)
            }}
          >
            <Popup>
              <div className="station-popup">
                <h3>{station.name}</h3>
                <strong>{hasAqi ? `AQI ${station.aqi}` : "AQI Unavailable"}</strong>
                <p>{getAQIStatus(station.aqi)}</p>
                <p>
                  PM2.5:{" "}
                  {typeof station.pm25 === "number"
                    ? `${station.pm25} µg/m³`
                    : "Unavailable"}
                </p>
                <p>
                  PM10:{" "}
                  {typeof station.pm10 === "number"
                    ? `${station.pm10} µg/m³`
                    : "Unavailable"}
                </p>
                <small>
                  {typeLabel}
                  {observed ? ` · ${observed}` : ""}
                </small>
              </div>
            </Popup>
          </CircleMarker>
        );
      })}
      </MapContainer>
    </div>
  );
}
