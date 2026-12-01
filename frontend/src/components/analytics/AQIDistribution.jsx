import { useMemo } from "react";
import { ChartPie } from "lucide-react";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip
} from "recharts";

import {
  calculateAQIDistribution
} from "../../utils/analyticsUtils";

export default function AQIDistribution({
  records
}) {
  const distribution = useMemo(
    () => calculateAQIDistribution(records),
    [records]
  );

  const chartData = useMemo(
    () => distribution.filter(item => item.count > 0),
    [distribution]
  );

  return (
    <section className="analytics-card">

      <div className="analytics-section-heading">

        <div>
          <h2>AQI Distribution</h2>
          <p>Air quality categories over the selected period</p>
        </div>

        <ChartPie size={24} />

      </div>

      {chartData.length ? (

        <div className="analytics-distribution-layout">

          <div className="analytics-donut-container">

            <ResponsiveContainer
              width="100%"
              height="100%"
            >

              <PieChart>

                <Pie
                  data={chartData}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="65%"
                  outerRadius="90%"
                  paddingAngle={2}
                  stroke="none"
                  isAnimationActive={false}
                >

                  {chartData.map(item => (
                    <Cell
                      key={item.name}
                      fill={item.color}
                    />
                  ))}

                </Pie>

                <Tooltip
                  formatter={value => [
                    `${value} hours`,
                    "Recorded hours"
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid var(--border)",
                    background: "var(--surface)",
                    color: "var(--text-primary)",
                    fontSize: "12px"
                  }}
                />

              </PieChart>

            </ResponsiveContainer>

            <div className="analytics-donut-center">

              <strong>{records.length}</strong>
              <span>Total Hours</span>

            </div>

          </div>

          <div className="analytics-distribution-legend">

            {distribution.map(item => (
              <div
                className="analytics-distribution-item"
                key={item.name}
              >

                <div className="analytics-distribution-row">

                  <span
                    className="analytics-status-dot"
                    style={{ background: item.color }}
                  />

                  <span>{item.name}</span>

                  <strong>{item.percentage}%</strong>

                </div>

                <div className="analytics-distribution-track">

                  <div
                    style={{
                      width: `${item.percentage}%`,
                      background: item.color
                    }}
                  />

                </div>

                <span className="analytics-distribution-hours">
                  {item.count} hours
                </span>

              </div>
            ))}

          </div>

        </div>

      ) : (
        <p className="analytics-empty">
          No AQI distribution data available.
        </p>
      )}

      <p className="analytics-note">
        Categories follow the Indian CPCB AQI scale.
        Percentages represent synthetic hourly records
        within the selected period.
      </p>

    </section>
  );
}
