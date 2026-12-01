
import {
  CalendarDays,
  CheckCircle2,
  Sun,
  House,
  Clock
} from "lucide-react";

import { activityTypes } from "../../data/plannerData";

export default function ExposureSummary({ activities }) {
  const total = activities.length;

  const completed = activities.filter(
    item => item.completed
  ).length;

  const outdoor = activities.filter(item =>
    activityTypes.find(
      type => type.id === item.type
    )?.outdoor === true
  );

  const indoor = activities.filter(item =>
    activityTypes.find(
      type => type.id === item.type
    )?.outdoor === false
  );

  const outdoorMinutes = outdoor.reduce(
    (sum, item) => sum + Number(item.duration),
    0
  );

  const progress = total
    ? Math.round((completed / total) * 100)
    : 0;

  const metrics = [
    {
      label: "Total Activities",
      value: total,
      icon: CalendarDays
    },
    {
      label: "Completed",
      value: completed,
      icon: CheckCircle2
    },
    {
      label: "Outdoor Activities",
      value: outdoor.length,
      icon: Sun
    },
    {
      label: "Indoor Activities",
      value: indoor.length,
      icon: House
    },
    {
      label: "Planned Outdoor Time",
      value: `${outdoorMinutes} min`,
      icon: Clock
    }
  ];

  return (
    <section className="exposure-summary-card">

      <div className="planner-section-heading">
        <div>
          <h2>Daily Activity Summary</h2>
          <p>Track your routine and outdoor time</p>
        </div>
      </div>

      <div className="exposure-metrics">

        {metrics.map(item => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="exposure-metric"
            >
              <Icon size={22} />
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </div>
          );
        })}

      </div>

      <div className="activity-progress">

        <div className="activity-progress-label">
          <span>Daily Completion</span>
          <strong>{progress}%</strong>
        </div>

        <div
          className="activity-progress-track"
          role="progressbar"
          aria-label="Daily activity completion"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div style={{ width: `${progress}%` }} />
        </div>

      </div>

      <p className="best-window-note">
        Planned outdoor time is not a measurement
        of actual pollution exposure.
      </p>

    </section>
  );
}
