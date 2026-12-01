import { useState, useMemo } from "react";

import { Activity } from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine
} from "recharts";

import {
  prepareAQIChartData,
  formatAnalysisPeriod,
  getAQISummary
} from "../../utils/analyticsUtils";
import { getAQIStatus } from "../../utils/aqi";
import AccessibleChartTable from "../common/AccessibleChartTable";

function AQITooltip({
  active,
  payload,
  label
}) {
  if (!active || !payload?.length) {
    return null;
  }

  const record = payload[0].payload;
  const category = getAQISummary(record.aqi);

  return (
    <div className="analytics-chart-tooltip">

      <strong>{label}</strong>

      <p>
        AQI: <b>{record.aqi}</b>
      </p>

      <p style={{ color: category.color }}>
        {category.label}
      </p>

      <p>Minimum: {record.minimum}</p>
      <p>Maximum: {record.maximum}</p>

    </div>
  );
}

export default function AQIHistoryChart({
  records,
  selectedRange
}) {
  const [showExtremes, setShowExtremes] =
    useState(false);

  const chartData = useMemo(
    () => prepareAQIChartData(records, selectedRange),
    [records, selectedRange]
  );

  const analysisPeriod = useMemo(
    () => formatAnalysisPeriod(records),
    [records]
  );

  const isHourly = selectedRange === "24h";

  return (
    <section className="analytics-card">

      <div className="analytics-section-heading">

        <div>
          <h2>AQI Historical Trends</h2>

          <p>
            {isHourly
              ? "Hourly AQI readings"
              : "Daily average AQI readings"}
          </p>
        </div>

        <Activity size={24} />

      </div>

      <div className="analytics-chart-toolbar">

        <span>
          {analysisPeriod}
        </span>

        {!isHourly && (
          <label className="analytics-chart-toggle">

            <input
              id="analytics-show-extremes"
              name="showExtremes"
              type="checkbox"
              checked={showExtremes}
              onChange={e =>
                setShowExtremes(e.target.checked)
              }
            />

            Show Min / Max

          </label>
        )}

      </div>

      {chartData.length > 0 ? (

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
                left: -20,
                bottom: 5
              }}
            >

              <defs>
                <linearGradient
                  id="analyticsAQIGradient"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor="#0D858C"
                    stopOpacity={0.30}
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
                domain={[
                  0,
                  dataMax => Math.max(
                    150,
                    Math.ceil(dataMax / 50) * 50
                  )
                ]}
                tick={{
                  fontSize: 12,
                  fill: "var(--text-secondary)"
                }}
                axisLine={false}
                tickLine={false}
              />

              <Tooltip content={<AQITooltip />} />

              <ReferenceLine
                y={50}
                stroke="#65B741"
                strokeDasharray="5 5"
              />

              <ReferenceLine
                y={100}
                stroke="#E8C547"
                strokeDasharray="5 5"
              />

              {showExtremes && !isHourly && (
                <Area
                  type="linear"
                  dataKey="maximum"
                  stroke="#F39C42"
                  strokeWidth={1.5}
                  fill="none"
                  dot={false}
                  isAnimationActive={false}
                />
              )}

              {showExtremes && !isHourly && (
                <Area
                  type="linear"
                  dataKey="minimum"
                  stroke="#65B741"
                  strokeWidth={1.5}
                  fill="none"
                  dot={false}
                  isAnimationActive={false}
                />
              )}

              <Area
                type="linear"
                dataKey="aqi"
                stroke="#0D858C"
                strokeWidth={3}
                fill="url(#analyticsAQIGradient)"
                dot={false}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />

            </AreaChart>

          </ResponsiveContainer>

        </div>

      ) : (
        <p className="analytics-empty">
          No historical records available.
        </p>
      )}

      <div className="analytics-chart-legend">

        <span>
          <i style={{ background: "#0D858C" }} />
          {isHourly ? "Hourly AQI" : "Average AQI"}
        </span>

        <span>
          <i style={{ background: "#65B741" }} />
          Good upper limit: 50
        </span>

        <span>
          <i style={{ background: "#E8C547" }} />
          Satisfactory upper limit: 100
        </span>

        {showExtremes && !isHourly && (
          <>
            <span>
              <i style={{ background: "#F39C42" }} />
              Maximum AQI
            </span>

            <span>
              <i style={{ background: "#65B741" }} />
              Minimum AQI
            </span>
          </>
        )}

      </div>

      <p className="analytics-note">
        Historical values are synthetic demonstration
        data, not actual monitoring station readings.
        Average AQI is a descriptive statistic,
        not an official calculated daily AQI.
      </p>

      {chartData.length > 0 && (
        <AccessibleChartTable
          summary={`${isHourly ? "Hourly" : "Daily average"} historical AQI chart covering ${chartData.length} periods for ${analysisPeriod}.`}
          caption="Historical AQI trends table"
          columns={["Period", "AQI", "Min", "Max", "Category"]}
          rows={chartData.map(item => [
            item.label,
            item.aqi,
            item.minimum,
            item.maximum,
            getAQIStatus(item.aqi)
          ])}
          toggleLabel="View historical AQI table"
        />
      )}

    </section>
  );
}
