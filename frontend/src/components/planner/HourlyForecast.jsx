import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceArea
} from "recharts";

import { Clock } from "lucide-react";

import useSettings from "../../hooks/useSettings";
import {
  formatCityTimeLabel,
  formatForecastPointLabel,
  getBestActivityWindow
} from "../../utils/plannerUtils";

import { getAQIStatus } from "../../utils/aqi";
import AccessibleChartTable from "../common/AccessibleChartTable";

export default function HourlyForecast({
  forecast = [],
  timeZone = "Asia/Kolkata",
  metadata = null,
  loading = false
}) {
  const { reducedMotion } = useSettings();
  const validPoints = (forecast || [])
    .filter(item => typeof item?.aqi === "number" && Number.isFinite(item.aqi))
    .map(item => ({
      ...item,
      pointKey: item.timestamp || item.time,
      axisLabel: formatCityTimeLabel(item.timestamp, item.time, timeZone),
      fullLabel: formatForecastPointLabel(item, timeZone)
    }));

  const best = getBestActivityWindow(validPoints, 3, timeZone);

  const labelByKey = new Map(
    validPoints.map(point => [point.pointKey, point])
  );

  return (
    <section className="hourly-forecast-card">
      <div className="planner-section-heading">
        <div>
          <h2>Hourly AQI Forecast</h2>
          <p>
            {metadata?.source
              ? `Next 24h CPCB-style predictions (${metadata.source} · ${timeZone})`
              : "Expected pollution levels over the next 24 hours"}
          </p>
        </div>

        <Clock size={24} />
      </div>

      <div className="planner-chart">
        {loading ? (
          <p className="page-description">Loading hourly forecast...</p>
        ) : validPoints.length === 0 ? (
          <p className="page-description">
            Hourly AQI forecast data is currently unavailable.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={validPoints}
              margin={{
                top: 15,
                right: 10,
                left: -20,
                bottom: 5
              }}
            >
              <defs>
                <linearGradient
                  id="plannerAQIGradient"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor="#0D858C"
                    stopOpacity={0.3}
                  />

                  <stop
                    offset="100%"
                    stopColor="#0D858C"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke="var(--border)"
                strokeDasharray="4 4"
                vertical={false}
              />

              <XAxis
                dataKey="pointKey"
                tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                tickFormatter={key => labelByKey.get(key)?.axisLabel || key}
                interval="preserveStartEnd"
                minTickGap={25}
              />

              <YAxis
                tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                domain={[0, "auto"]}
              />

              <Tooltip
                labelFormatter={key => labelByKey.get(key)?.fullLabel || key}
                formatter={value => [
                  `${value} (${getAQIStatus(value)})`,
                  "Predicted AQI"
                ]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text-primary)"
                }}
              />

              {best && (
                <ReferenceArea
                  x1={best.startKey}
                  x2={best.endKey}
                  fill="#65B741"
                  fillOpacity={0.15}
                />
              )}

              <Area
                type="linear"
                dataKey="aqi"
                stroke="var(--primary)"
                strokeWidth={3}
                fill="url(#plannerAQIGradient)"
                activeDot={{ r: 6 }}
                isAnimationActive={!reducedMotion}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="planner-chart-legend">
        <span>
          <i className="forecast-line-dot" />
          Hourly AQI sample
        </span>

        <span>
          <i className="forecast-window-dot" />
          Lowest predicted AQI window
        </span>
      </div>

      {!loading && validPoints.length > 0 && (
        <AccessibleChartTable
          summary={`24-hour AQI forecast with ${validPoints.length} samples.${best ? ` Lowest predicted window: ${best.label || `${best.startLabel} to ${best.endLabel}`}.` : ""}`}
          caption="Hourly AQI forecast table"
          columns={["Time", "Predicted AQI", "Category"]}
          rows={validPoints.map(point => [
            point.fullLabel || point.axisLabel,
            point.aqi,
            getAQIStatus(point.aqi)
          ])}
          toggleLabel="View hourly forecast table"
        />
      )}
    </section>
  );
}
