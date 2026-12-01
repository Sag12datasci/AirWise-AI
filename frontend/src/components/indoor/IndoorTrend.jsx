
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

export default function IndoorTrend({ trend }) {
  const { reducedMotion } = useSettings();

  return (
    <section className="indoor-trend-card">

      <div className="indoor-trend-heading">

        <div className="indoor-section-heading">
          <h2>Indoor Air Quality Trend</h2>
          <p>Simulated living room readings</p>
        </div>

        <TrendingUp size={24} />

      </div>

      <div className="indoor-trend-chart">

        <ResponsiveContainer width="100%" height="100%">

          <AreaChart
            data={trend}
            margin={{
              top: 10,
              right: 12,
              left: -20,
              bottom: 5
            }}
          >

            <defs>
              <linearGradient
                id="indoorGradient"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor="#0D858C"
                  stopOpacity={0.35}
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
              dataKey="time"
              tickFormatter={formatTime}
              tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
              minTickGap={20}
            />

            <YAxis
              domain={[0, "auto"]}
              tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
            />

            <Tooltip
              labelFormatter={formatTime}
              formatter={value => [
                `${value} (${getAQIStatus(value)})`,
                "Sample AQI"
              ]}
              contentStyle={{
                borderRadius: "12px",
                border: "1px solid var(--border)",
                background: "var(--surface)",
                color: "var(--text-primary)"
              }}
            />

            <Area
              type="linear"
              dataKey="aqi"
              stroke="var(--primary)"
              strokeWidth={3}
              fill="url(#indoorGradient)"
              activeDot={{ r: 6 }}
              isAnimationActive={!reducedMotion}
            />

          </AreaChart>

        </ResponsiveContainer>

      </div>

      {trend.length > 0 && (
        <AccessibleChartTable
          summary={`Simulated indoor air quality trend with ${trend.length} samples.`}
          caption="Simulated indoor air quality readings"
          columns={["Time", "Sample AQI", "Category"]}
          rows={trend.slice(0, 12).map(item => [
            formatTime(item.time),
            item.aqi,
            getAQIStatus(item.aqi)
          ])}
          toggleLabel="View indoor trend table"
        />
      )}

    </section>
  );
}
