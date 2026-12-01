
import { useState } from "react";

import {
  Download,
  FileSpreadsheet,
  Database,
  Info
} from "lucide-react";

import {
  exportAnalyticsCSV,
  formatAnalysisPeriod
} from "../../utils/analyticsUtils";

import {
  dateRanges
} from "../../data/analyticsData";

export default function ExportControls({
  records,
  selectedRange
}) {
  const [message, setMessage] = useState("");

  const range = dateRanges.find(
    item => item.id === selectedRange
  );

  function handleExport() {
    try {
      const success = exportAnalyticsCSV(
        records,
        selectedRange
      );

      setMessage(
        success
          ? "CSV download initiated."
          : "No records available to export."
      );
    } catch {
      setMessage(
        "Unable to export records. Please try again."
      );
    }
  }

  return (
    <section className="analytics-card">

      <div className="analytics-section-heading">

        <div>
          <h2>Export Analytics</h2>

          <p>
            Download air quality records for further analysis
          </p>
        </div>

        <Download size={24} />

      </div>

      <div className="analytics-export-preview">

        <div className="analytics-export-icon">
          <FileSpreadsheet size={30} />
        </div>

        <div className="analytics-export-details">

          <strong>AirWise AI Historical Dataset</strong>

          <span>
            CSV file · {records.length} records
          </span>

          <span>
            {formatAnalysisPeriod(records)}
          </span>

        </div>

      </div>

      <div className="analytics-export-metadata">

        <span>
          <Database size={17} />
          {range?.label || "Selected period"}
        </span>

        <span>6 pollutants + AQI</span>

      </div>

      <button
        type="button"
        className="analytics-export-button"
        disabled={!records.length}
        onClick={handleExport}
      >

        <Download size={19} />

        Download CSV

      </button>

      {message && (
        <p
          className="analytics-export-message"
          role="status"
        >
          {message}
        </p>
      )}

      <div className="analytics-export-note">

        <Info size={18} />

        <span>
          Exported records contain synthetic demonstration
          data and should not be treated as official
          air quality measurements.
        </span>

      </div>

    </section>
  );
}
