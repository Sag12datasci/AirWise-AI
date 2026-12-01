import {
  Plus,
  Footprints,
  Bike,
  ShoppingBag,
  BookOpen,
  Dumbbell,
  Briefcase,
  Bus,
  CalendarDays,
  Clock,
  Pencil,
  Trash2,
  CheckCircle2,
  Circle
} from "lucide-react";

import useSettings from "../../hooks/useSettings";
import { activityTypes } from "../../data/plannerData";

import {
  formatTime,
  getAQIAtTime,
  sortActivities
} from "../../utils/plannerUtils";

import { getAQICategory, getAQICategoryTheme } from "../../utils/aqi";

const icons = {
  walking: Footprints,
  running: Footprints,
  cycling: Bike,
  commuting: Bus,
  shopping: ShoppingBag,
  exercise: Dumbbell,
  studying: BookOpen,
  working: Briefcase,
  other: CalendarDays
};

export default function ActivityTimeline({
  activities,
  forecast,
  timeZone = "Asia/Kolkata",
  metadata = null,
  onAdd,
  onEdit,
  onDelete,
  onToggle
}) {
  const { settings, resolvedTheme } = useSettings();
  const isDark = resolvedTheme === "dark";
  const cautiousThreshold =
    settings.health.sensitiveGroup || settings.health.sensitivity === "high"
      ? 100
      : settings.health.sensitivity === "moderate"
        ? 100
        : 150;
  const sorted = sortActivities(activities);

  return (
    <section className="activity-timeline-card">
      <div className="planner-section-heading">
        <div>
          <h2>Daily Activities</h2>
          <p>Organize your daily routine</p>
        </div>

        <button
          type="button"
          className="planner-primary-button"
          onClick={onAdd}
        >
          <Plus size={18} />
          Add Activity
        </button>
      </div>

      {sorted.length === 0 && (
        <div className="activity-empty">
          <CalendarDays size={42} />

          <h3>No activities scheduled</h3>

          <p>
            Add your first activity to start planning.
          </p>
        </div>
      )}

      <div className="activity-list">
        {sorted.map(activity => {
          const Icon = icons[activity.type] || CalendarDays;

          const type = activityTypes.find(
            item => item.id === activity.type
          );

          const matched = getAQIAtTime(
            activity.time,
            forecast,
            timeZone
          );
          const aqi = matched ? matched.aqi : null;
          const category = getAQICategory(aqi);
          const catTheme = getAQICategoryTheme(category, isDark);

          return (
            <article
              key={activity.id}
              className={`activity-item ${
                activity.completed
                  ? "activity-completed"
                  : ""
              }`}
            >
              <div className="activity-item-main">
                <div className="activity-icon">
                  <Icon size={24} />
                </div>

                <div className="activity-information">
                  <h3>{activity.title}</h3>

                  <p>{type?.label || "Other Activity"}</p>

                  <div className="activity-time">
                    <Clock size={14} />
                    {formatTime(activity.time)}
                    {" · "}
                    Duration: {activity.duration} min
                  </div>
                </div>

                <button
                  type="button"
                  className="activity-check-button"
                  onClick={() => onToggle(activity.id)}
                  aria-label="Toggle activity completion"
                  aria-pressed={activity.completed}
                >
                  {activity.completed
                    ? <CheckCircle2 size={24} />
                    : <Circle size={24} />}
                </button>
              </div>

              <div className="activity-item-footer">
                <div className="activity-aqi-info">
                  {type?.outdoor === true ? (
                    matched ? (
                      <>
                        <strong style={{ color: catTheme.textColor }}>
                          AQI {aqi} · {category.label}
                        </strong>
                        <span>
                          Hourly sample: {matched.dateLabel ? `${matched.dateLabel}, ` : ""}
                          {matched.timeLabel}
                          {matched.isNextDay ? " (next-day forecast)" : ""}
                          {" · reflects start hour, not full "}
                          {activity.duration} min duration
                        </span>
                      </>
                    ) : (
                      <span>Forecast unavailable for this hour</span>
                    )
                  ) : (
                    <span>
                      {type?.outdoor === false
                        ? "Indoor activity"
                        : "Exposure not classified"}
                    </span>
                  )}
                </div>

                <div className="activity-item-actions">
                  <button
                    type="button"
                    className="planner-icon-button"
                    onClick={() => onEdit(activity)}
                    aria-label="Edit activity"
                  >
                    <Pencil size={17} />
                  </button>

                  <button
                    type="button"
                    className="planner-icon-button delete-activity"
                    onClick={() => onDelete(activity.id)}
                    aria-label="Delete activity"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>

              {type?.outdoor === true &&
                aqi !== null &&
                aqi > cautiousThreshold && (
                  <p className="activity-warning">
                    Elevated {metadata?.is_demo ? "demonstration" : "predicted"} pollution at{" "}
                    {matched?.dateLabel ? `${matched.dateLabel} ` : ""}
                    {matched?.timeLabel}.{" "}
                    {settings.health.sensitiveGroup || settings.health.sensitivity !== "general"
                      ? `Adjusted for your ${settings.health.sensitivity} sensitivity preferences: consider a cleaner window or indoor option.`
                      : "Consider a lower-AQI window."}
                  </p>
                )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
