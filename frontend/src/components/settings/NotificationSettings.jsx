
import {
  Bell,
  Wind,
  CalendarDays,
  CloudSun,
  Leaf,
  Info
} from "lucide-react";

import {
  alertThresholdOptions
} from "../../data/settingsData";

const notificationOptions = [
  {
    id: "aqiAlerts",
    title: "Air Quality Alerts",
    description: "Receive alerts when AQI exceeds your threshold",
    icon: Wind
  },
  {
    id: "dailySummary",
    title: "Daily Air Quality Summary",
    description: "Receive a daily environmental overview",
    icon: CalendarDays
  },
  {
    id: "weatherAlerts",
    title: "Weather Alerts",
    description: "Receive important weather updates",
    icon: CloudSun
  },
  {
    id: "ecoReminders",
    title: "Eco-Friendly Reminders",
    description: "Receive sustainable lifestyle reminders",
    icon: Leaf
  }
];

export default function NotificationSettings({
  notifications,
  onChange
}) {
  return (
    <section className="settings-card">

      <div className="settings-section-heading">
        <div>
          <h2>Notifications</h2>
          <p>Manage your environmental alert preferences</p>
        </div>

        <Bell size={24} />
      </div>

      <div className="settings-notification-list">

        {notificationOptions.map(option => {
          const Icon = option.icon;

          return (
            <div
              className="settings-option-row"
              key={option.id}
            >

              <div className="settings-option-content">

                <div className="settings-feature-icon">
                  <Icon size={21} />
                </div>

                <div>
                  <h3>{option.title}</h3>
                  <p>{option.description}</p>
                </div>

              </div>

              <button
                type="button"
                role="switch"
                aria-label={option.title}
                aria-checked={notifications[option.id]}
                className={
                  `settings-switch ${
                    notifications[option.id]
                      ? "active"
                      : ""
                  }`
                }
                onClick={() =>
                  onChange(
                    option.id,
                    !notifications[option.id]
                  )
                }
              >
                <span />
              </button>

            </div>
          );
        })}

      </div>

      <div className="settings-threshold-panel">

        <label className="settings-field">

          <span>AQI Alert Threshold</span>

          <select
            id="settings-alert-threshold"
            name="alertThreshold"
            value={notifications.alertThreshold}
            disabled={!notifications.aqiAlerts}
            onChange={event =>
              onChange(
                "alertThreshold",
                Number(event.target.value)
              )
            }
          >
            {alertThresholdOptions.map(option => (
              <option
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>

        </label>

        <p>
          {notifications.aqiAlerts
            ? `Preferred alert threshold: AQI above ${notifications.alertThreshold}.`
            : "Enable Air Quality Alerts to configure the threshold."}
        </p>

      </div>

      <div className="settings-info-note">
        <Info size={18} />

        <span>
          Notification preferences are evaluated locally against live
          environmental readings in the Notification Centre. Demo or stale
          fallback readings never trigger live threshold alerts, and daily
          summaries are capped at once per day.
        </span>
      </div>

    </section>
  );
}
