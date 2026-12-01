
import { useState, useMemo } from "react";

import AnalyticsHeader from "../components/analytics/AnalyticsHeader";
import DateRangeFilter from "../components/analytics/DateRangeFilter";
import AnalyticsOverview from "../components/analytics/AnalyticsOverview";
import AQIHistoryChart from "../components/analytics/AQIHistoryChart";
import PollutantTrendChart from "../components/analytics/PollutantTrendChart";
import AQIDistribution from "../components/analytics/AQIDistribution";
import PollutionPatterns from "../components/analytics/PollutionPatterns";
import EnvironmentalSummary from "../components/analytics/EnvironmentalSummary";
import ExportControls from "../components/analytics/ExportControls";

import {
  analyticsData,
  historicalData
} from "../data/analyticsData";

import {
  filterHistoricalData
} from "../utils/analyticsUtils";

import "../styles/analytics.css";

export default function Analytics() {
  const [selectedRange, setSelectedRange] =
    useState("7d");

  const records = useMemo(
    () => filterHistoricalData(
      historicalData,
      selectedRange
    ),
    [selectedRange]
  );

  return (
    <section className="analytics-page">

      <AnalyticsHeader
        location={analyticsData.location}
        isDemo={analyticsData.isDemo}
      />

      <DateRangeFilter
        selectedRange={selectedRange}
        onRangeChange={setSelectedRange}
      />

      <AnalyticsOverview
        records={records}
      />

      <AQIHistoryChart
        records={records}
        selectedRange={selectedRange}
      />

      <PollutantTrendChart
        records={records}
        selectedRange={selectedRange}
      />

      <div className="analytics-two-column">

        <AQIDistribution
          records={records}
        />

        <PollutionPatterns
          records={records}
        />

      </div>

      <EnvironmentalSummary />

      <ExportControls
        records={records}
        selectedRange={selectedRange}
      />

    </section>
  );
}
