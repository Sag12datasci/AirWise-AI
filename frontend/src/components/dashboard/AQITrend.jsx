import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from "recharts";

import { TrendingUp } from "lucide-react";
import useSettings from "../../hooks/useSettings";
import { formatTime } from "../../utils/plannerUtils";
import { getAQIStatus } from "../../utils/aqi";
import AccessibleChartTable from "../common/AccessibleChartTable";

export default function AQITrend({ data = [], metadata = null, loading = false }) {
  const { reducedMotion } = useSettings();

  const chartData = (data || [])
    .filter(item => typeof item?.aqi === "number" && Number.isFinite(item.aqi))
    .slice(0, 12)
    .map(item => ({
      ...item,
      label: formatTime(item.time)
    }));

  const footerLabel = metadata?.is_demo
    ? "Air Quality Index · Demonstration fallback"
    : metadata?.is_stale
      ? "Air Quality Index · Stale cached forecast"
      : "CPCB-style AQI forecast · Open-Meteo CAMS";

  return (
    <section className="dashboard-chart-card">
      <div className="section-heading">
        <div>
          <h2>AQI Trend</h2>
          <p>Upcoming hourly air quality</p>
        </div>

        <TrendingUp size={22} color="var(--primary)" />
      </div>

      <div className="chart-container">
        {loading ? (
          <p className="page-description">Loading hourly AQI trend...</p>
        ) : chartData.length === 0 ? (
          <p className="page-description">Hourly AQI forecast is currently unavailable.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient
                  id="aqiGradient"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor="#25B9B1"
                    stopOpacity={0.4}
                  />
                  <stop
                    offset="100%"
                    stopColor="#25B9B1"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="4 4"
                stroke="var(--border)"
                vertical={false}
              />

              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                axisLine={false}
                tickLine={false}
                minTickGap={20}
              />

              <YAxis
                tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                axisLine={false}
                tickLine={false}
                domain={[0, "auto"]}
                width={35}
              />

              <Tooltip
                formatter={(value) => [value, "AQI"]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text-primary)"
                }}
              />

              <Area
                type="monotone"
                dataKey="aqi"
                stroke="var(--primary)"
                strokeWidth={3}
                fill="url(#aqiGradient)"
                activeDot={{ r: 6 }}
                isAnimationActive={!reducedMotion}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="chart-footer">
        <span className="chart-legend-dot" />
        <span>{footerLabel}</span>
      </div>

      {!loading && chartData.length > 0 && (
        <AccessibleChartTable
          summary={`Hourly AQI forecast with ${chartData.length} points from ${chartData[0].label} to ${chartData[chartData.length - 1].label}.`}
          caption="Upcoming hourly AQI forecast"
          columns={["Time", "AQI", "Category"]}
          rows={chartData.map(item => [
            item.label,
            item.aqi,
            getAQIStatus(item.aqi)
          ])}
          toggleLabel="View hourly AQI table"
        />
      )}
    </section>
  );
}
