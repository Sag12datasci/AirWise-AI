import { useState, useMemo } from "react";
import { FlaskConical } from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip
} from "recharts";

import {
  pollutantConfig
} from "../../data/analyticsData";

import {
  preparePollutantChartData,
  calculatePollutantAverage
} from "../../utils/analyticsUtils";
import AccessibleChartTable from "../common/AccessibleChartTable";

export default function PollutantTrendChart({
  records,
  selectedRange
}) {
  const [selectedPollutant, setSelectedPollutant] =
    useState("pm25");

  const pollutant = pollutantConfig.find(
    item => item.id === selectedPollutant
  );

  const chartData = useMemo(
    () => preparePollutantChartData(
      records,
      selectedPollutant,
      selectedRange
    ),
    [records, selectedPollutant, selectedRange]
  );

  const { average, minimum, maximum } = useMemo(() => {
    const values = records
      .map(record => record[selectedPollutant])
      .filter(Number.isFinite);

    return {
      average: calculatePollutantAverage(
        records,
        selectedPollutant
      ),
      minimum: values.length ? Math.min(...values) : null,
      maximum: values.length ? Math.max(...values) : null
    };
  }, [records, selectedPollutant]);

  return (
    <section className="analytics-card">

      <div className="analytics-section-heading">

        <div>
          <h2>Pollutant Analysis</h2>
          <p>Explore individual pollutant concentrations</p>
        </div>

        <FlaskConical size={24} />

      </div>

      <div className="analytics-pollutant-options">

        {pollutantConfig.map(item => (
          <button
            type="button"
            key={item.id}
            aria-pressed={selectedPollutant === item.id}
            className={`analytics-pollutant-button ${
              selectedPollutant === item.id
                ? "analytics-pollutant-active"
                : ""
            }`}
            onClick={() => setSelectedPollutant(item.id)}
          >
            {item.name}
          </button>
        ))}

      </div>

      <div className="analytics-pollutant-summary">

        {[
          { label: "Average", value: average },
          { label: "Minimum", value: minimum },
          { label: "Maximum", value: maximum }
        ].map(item => (
          <div
            className="analytics-pollutant-stat"
            key={item.label}
          >
            <span>{item.label}</span>

            <strong>
              {item.value?.toFixed(2) ?? "—"}
            </strong>

            <span>{pollutant.unit}</span>
          </div>
        ))}

      </div>

      {chartData.length ? (

        <div className="analytics-chart-container">

          <ResponsiveContainer
            width="100%"
            height="100%"
          >

            <AreaChart
              data={chartData}
              margin={{
                top: 15,
                right: 12,
                left: -15,
                bottom: 5
              }}
            >

              <defs>
                <linearGradient
                  id="pollutantGradient"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={pollutant.color}
                    stopOpacity={0.3}
                  />

                  <stop
                    offset="100%"
                    stopColor={pollutant.color}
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
                dataKey="label"
                tick={{
                  fontSize: 12,
                  fill: "var(--text-secondary)"
                }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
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
                  `${Number(value).toFixed(2)} ${pollutant.unit}`,
                  pollutant.name
                ]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text-primary)",
                  fontSize: "12px"
                }}
              />

              <Area
                type="linear"
                dataKey="value"
                stroke={pollutant.color}
                strokeWidth={3}
                fill="url(#pollutantGradient)"
                dot={false}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />

            </AreaChart>

          </ResponsiveContainer>

        </div>

      ) : (
        <p className="analytics-empty">
          No pollutant records available.
        </p>
      )}

      <div className="analytics-chart-legend">

        <span>
          <i style={{ background: pollutant.color }} />

          {pollutant.name} ({pollutant.unit})
        </span>

      </div>

      <p className="analytics-note">
        {selectedRange === "24h"
          ? "Showing individual hourly concentrations."
          : "Showing daily average concentrations."}

        {" "}All concentrations are synthetic
        demonstration values.
      </p>

      {chartData.length > 0 && (
        <AccessibleChartTable
          summary={`${pollutant.name} trend chart with ${chartData.length} periods in ${pollutant.unit}. Average ${average?.toFixed(2) ?? "N/A"}, minimum ${minimum?.toFixed(2) ?? "N/A"}, maximum ${maximum?.toFixed(2) ?? "N/A"}.`}
          caption={`${pollutant.name} (${pollutant.unit}) trend table`}
          columns={["Period", `${pollutant.name} (${pollutant.unit})`]}
          rows={chartData.map(item => [
            item.label,
            Number.isFinite(item.value) ? item.value.toFixed(2) : "Unavailable"
          ])}
          toggleLabel={`View ${pollutant.name} data table`}
        />
      )}

    </section>
  );
}
