
import {
  Sofa,
  Bed,
  CookingPot,
  BookOpen,
  ChevronRight,
  House
} from "lucide-react";

import useSettings from "../../hooks/useSettings";
import {
  getAQICategory,
  getAQICategoryTheme,
  getAQIStatus
} from "../../utils/aqi";

const icons = {
  living: Sofa,
  bedroom: Bed,
  kitchen: CookingPot,
  study: BookOpen
};

export default function RoomComparison({
  rooms,
  selectedRoom,
  onSelect
}) {
  const { resolvedTheme } = useSettings();
  const isDark = resolvedTheme === "dark";

  return (
    <section className="room-comparison-card">

      <div className="indoor-section-heading">
        <h2>Room Comparison</h2>
        <p>Select a room to explore its air quality</p>
      </div>

      <div className="room-list">

        {rooms.map(room => {
          const Icon = icons[room.id] || House;
          const active = selectedRoom === room.id;
          const category = getAQICategory(room.aqi);
          const catTheme = getAQICategoryTheme(category, isDark);

          return (
            <button
              type="button"
              key={room.id}
              className={`room-item ${
                active ? "room-item-active" : ""
              }`}
              onClick={() => onSelect(room.id)}
              aria-pressed={active}
            >

              <div className="room-icon">
                <Icon size={24} />
              </div>

              <div className="room-information">
                <h3>{room.name}</h3>

                <span>
                  {getAQIStatus(room.aqi)}
                </span>
              </div>

              <div className="room-aqi">

                <strong style={{
                  color: catTheme.textColor
                }}>
                  {room.aqi}
                </strong>

                <span>AQI</span>

              </div>

              <ChevronRight
                size={18}
                className="room-arrow"
              />

            </button>
          );
        })}

      </div>

    </section>
  );
}
