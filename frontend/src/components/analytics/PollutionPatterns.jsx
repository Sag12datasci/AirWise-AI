import { useMemo } from "react";

import {
  Clock,
  TrendingDown,
  TrendingUp
} from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip
} from "recharts";

import {
  calculateHourlyPatterns
} from "../../utils/analyticsUtils";

import {
  getAQIColor,
  getAQIStatus
} from "../../utils/aqi";
import AccessibleChartTable from "../common/AccessibleChartTable";

export default function PollutionPatterns({
  records
}) {
  const patterns = useMemo(
    () => calculateHourlyPatterns(records),
    [records]
  );

  const { validPatterns, lowest, highest } = useMemo(() => {
    const valid = patterns.filter(
      item => Number.isFinite(item.averageAQI)
    );

    const sorted = [...valid].sort(
      (a, b) => a.averageAQI - b.averageAQI
    );

    return {
      validPatterns: valid,
      lowest: sorted[0],
      highest: sorted[sorted.length - 1]
    };
  }, [patterns]);

  return (
    <section className="analytics-card">

      <div className="analytics-section-heading">

        <div>
          <h2>Daily Pollution Patterns</h2>
          <p>Understand how air quality changes throughout the day</p>
        </div>

        <Clock size={24} />

      </div>

      {validPatterns.length ? (

        <>

          <div className="analytics-pattern-grid">

            <article className="analytics-pattern-card pattern-low">

              <TrendingDown size={24} />

              <span>Lowest Average AQI</span>

              <strong>{lowest.label}</strong>

              <p>Average AQI: {lowest.averageAQI}</p>

            </article>

            <article className="analytics-pattern-card pattern-high">

              <TrendingUp size={24} />

              <span>Highest Average AQI</span>

              <strong>{highest.label}</strong>

              <p>Average AQI: {highest.averageAQI}</p>

            </article>

          </div>

          <div className="analytics-chart-container">

            <ResponsiveContainer
              width="100%"
              height="100%"
            >

              <BarChart
                data={patterns}
                margin={{
                  top: 15,
                  right: 10,
                  left: -20,
                  bottom: 5
                }}
              >

                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="4 4"
                  vertical={false}
                />

                <XAxis
                  dataKey="label"
                  interval={3}
                  tick={{
                    fontSize: 12,
                    fill: "var(--text-secondary)"
                  }}
                  axisLine={false}
                  tickLine={false}
                />

                <YAxis
                  domain={[0, "auto"]}
                  tick={{
                    fontSize: 12,
                    fill: "var(--text-secondary)"
                  }}
                  axisLine={false}
                  tickLine={false}
                />

                <Tooltip
                  formatter={value => [
                    value,
                    "Average AQI"
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid var(--border)",
                    background: "var(--surface)",
                    color: "var(--text-primary)",
                    fontSize: "12px"
                  }}
                />

                <Bar
                  dataKey="averageAQI"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                >

                  {patterns.map(item => (
                    <Cell
                      key={item.hour}
                      fill={
                        Number.isFinite(item.averageAQI)
                          ? getAQIColor(item.averageAQI)
                          : "#94A3B8"
                      }
                    />
                  ))}

                </Bar>

              </BarChart>

            </ResponsiveContainer>

          </div>

          <p className="analytics-note">
            These patterns describe the selected
            historical demonstration records.
            Lower historical AQI does not guarantee
            cleaner air at the same time in the future.
            Check current conditions before planning
            outdoor activities.
          </p>

          <AccessibleChartTable
            summary={`Daily hourly average AQI pattern across ${validPatterns.length} hours. Lowest average ${lowest.label} (${lowest.averageAQI}), highest average ${highest.label} (${highest.averageAQI}).`}
            caption="Hourly average AQI patterns"
            columns={["Hour", "Average AQI", "Category"]}
            rows={validPatterns.map(item => [
              item.label,
              item.averageAQI,
              getAQIStatus(item.averageAQI)
            ])}
            toggleLabel="View hourly patterns table"
          />

        </>

      ) : (
        <p className="analytics-empty">
          No pollution patterns available.
        </p>
      )}

    </section>
  );
}
