
import { House, Wind } from "lucide-react";
import useSettings from "../../hooks/useSettings";

import {
  getAQICategory,
  getAQICategoryTheme
} from "../../utils/aqi";

export default function IndoorAQIHero({ room }) {
  const { resolvedTheme } = useSettings();
  const isDark = resolvedTheme === "dark";
  const category = getAQICategory(room.aqi);
  const catTheme = getAQICategoryTheme(category, isDark);
  const color = category.color;
  const status = category.label;

  const radius = 62;
  const circumference = 2 * Math.PI * radius;

  const progress =
    Math.min(500, Math.max(0, room.aqi)) / 500;

  return (
    <section className="indoor-hero">

      <div className="indoor-hero-content">

        <div className="indoor-hero-label">
          <House size={18} />
          Indoor Air Quality
        </div>

        <h2>{room.name}</h2>

        <h3 style={{ color: catTheme.textColor }}>
          {status}
        </h3>

        <p>Simulated room air quality index</p>

        <div className="indoor-hero-tag">
          <Wind size={16} />
          Illustrative AQI
        </div>

      </div>

      <div className="indoor-gauge">

        <svg
          viewBox="0 0 160 160"
          role="img"
          aria-label={`Simulated AQI ${room.aqi}, ${status}`}
        >

          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="var(--gauge-track)"
            strokeWidth="12"
          />

          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={
              circumference * (1 - progress)
            }
            transform="rotate(-90 80 80)"
          />

          <text
            x="80"
            y="82"
            textAnchor="middle"
            fontSize="42"
            fontWeight="800"
            fill="var(--text-primary)"
          >
            {room.aqi}
          </text>

          <text
            x="80"
            y="105"
            textAnchor="middle"
            fontSize="13"
            fill="var(--text-secondary)"
          >
            AQI
          </text>

        </svg>

      </div>

    </section>
  );
}
