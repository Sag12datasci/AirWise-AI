import { useState } from "react";

import IndoorHeader from "../components/indoor/IndoorHeader";
import IndoorAQIHero from "../components/indoor/IndoorAQIHero";
import IndoorMetrics from "../components/indoor/IndoorMetrics";
import RoomComparison from "../components/indoor/RoomComparison";
import VentilationAdvice from "../components/indoor/VentilationAdvice";
import PurifierRecommendations from "../components/indoor/PurifierRecommendations";
import IndoorChecklist from "../components/indoor/IndoorChecklist";
import IndoorTrend from "../components/indoor/IndoorTrend";

import { indoorData } from "../data/indoorData";
import { getRoomMetrics } from "../utils/indoorUtils";
import useSettings from "../hooks/useSettings";
import { useOutdoorAqi } from "../hooks/useEnvironmentData";

import "../styles/indoor.css";

export default function IndoorAir() {
  const { settings } = useSettings();
  const { city, country } = settings.location;

  const [selectedRoom, setSelectedRoom] = useState("living");

  const {
    data: outdoorAqi,
    loading: outdoorLoading,
    error: outdoorError,
    retry: retryOutdoor
  } = useOutdoorAqi(city);

  const room = indoorData.rooms.find(
    item => item.id === selectedRoom
  ) || indoorData.rooms[0];

  const metrics = getRoomMetrics(
    room,
    indoorData.metrics
  );

  const pm25Reading = outdoorAqi?.pollutants?.find(
    item => item.name === "PM2.5"
  );
  const outdoorPM25 =
    typeof pm25Reading?.value === "number" && Number.isFinite(pm25Reading.value)
      ? pm25Reading.value
      : null;

  const locationLabel = `${outdoorAqi?.city || city}, ${outdoorAqi?.country || country}`;

  return (
    <section className="indoor-page">
      <IndoorHeader
        location={locationLabel}
        isDemo={indoorData.isDemo}
      />

      <IndoorAQIHero room={room} />

      <IndoorMetrics metrics={metrics} />

      <RoomComparison
        rooms={indoorData.rooms}
        selectedRoom={selectedRoom}
        onSelect={setSelectedRoom}
      />

      <div className="indoor-two-column">
        <VentilationAdvice
          room={room}
          outdoorPM25={outdoorPM25}
          outdoorMetadata={outdoorAqi?.metadata}
          outdoorLoading={outdoorLoading}
          outdoorError={outdoorError}
          onRetryOutdoor={retryOutdoor}
        />

        <PurifierRecommendations />
      </div>

      <IndoorTrend trend={indoorData.hourlyTrend} />

      <IndoorChecklist />
    </section>
  );
}
