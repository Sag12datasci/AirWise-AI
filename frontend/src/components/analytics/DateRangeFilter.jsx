
import { CalendarDays } from "lucide-react";
import { dateRanges } from "../../data/analyticsData";

export default function DateRangeFilter({
  selectedRange,
  onRangeChange
}) {
  return (
    <section className="analytics-filter">

      <div className="analytics-filter-label">
        <CalendarDays size={20} />
        <span>Analysis Period</span>
      </div>

      <div className="analytics-range-options">

        {dateRanges.map(range => (
          <button
            type="button"
            key={range.id}
            className={`analytics-range-button ${
              selectedRange === range.id
                ? "analytics-range-active"
                : ""
            }`}
            aria-pressed={selectedRange === range.id}
            onClick={() => onRangeChange(range.id)}
          >
            {range.label}
          </button>
        ))}

      </div>

    </section>
  );
}
