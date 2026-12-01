import { CalendarDays } from "lucide-react";
import useSettings from "../../hooks/useSettings";
import { getAQICategory, getAQICategoryTheme } from "../../utils/aqi";

export default function AQIForecast({ data = [], metadata = null, loading = false }) {
  const { resolvedTheme } = useSettings();
  const isDark = resolvedTheme === "dark";

  const footerLabel = metadata?.is_demo
    ? "Demonstration fallback · India CPCB AQI"
    : metadata?.is_stale
      ? "Stale cached 5-day forecast · India CPCB-style"
      : "5-day model forecast · Open-Meteo CAMS (India CPCB-style)";

  return (
    <section className="dashboard-chart-card">
      <div className="section-heading">
        <div>
          <h2>5-Day Outlook</h2>
          <p>Upcoming air quality conditions</p>
        </div>

        <CalendarDays size={22} color="var(--primary)" />
      </div>

      <div className="forecast-list">
        {loading && (
          <p className="page-description">Loading 5-day outlook...</p>
        )}

        {!loading && data.length === 0 && (
          <p className="page-description">
            5-day outlook is currently unavailable.
          </p>
        )}

        {!loading &&
          data.map((item) => {
            const hasAqi = typeof item.aqi === "number" && Number.isFinite(item.aqi);
            const category = getAQICategory(item.aqi);
            const catTheme = getAQICategoryTheme(category, isDark);

            return (
              <article
                className="forecast-row"
                key={item.date || item.day}
              >
                <span className="forecast-day">
                  {item.day}
                </span>

                <div className="forecast-track">
                  <div
                    className="forecast-fill"
                    style={{
                      width: hasAqi
                        ? `${Math.min(100, Math.max(0, (item.aqi / 500) * 100))}%`
                        : "0%",
                      background: category.color
                    }}
                  />
                </div>

                <strong className="forecast-value">
                  {hasAqi ? item.aqi : "N/A"}
                </strong>

                <span
                  className="forecast-status"
                  style={{
                    color: catTheme.textColor,
                    background: catTheme.tintBg,
                    borderColor: catTheme.borderColor
                  }}
                >
                  {category.label}
                </span>
              </article>
            );
          })}
      </div>

      <div className="chart-footer">
        {footerLabel}
      </div>
    </section>
  );
}
