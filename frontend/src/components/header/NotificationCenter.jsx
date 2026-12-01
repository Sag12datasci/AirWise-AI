import {
  useState,
  useEffect,
  useRef
} from "react";

import { Link } from "react-router-dom";

import {
  Bell,
  BellOff,
  Wind,
  Leaf,
  CloudSun,
  ChartNoAxesCombined,
  CheckCheck,
  Trash2,
  Settings,
  FlaskConical,
  X
} from "lucide-react";

import useSettings from "../../hooks/useSettings";
import {
  fetchCurrentAqi,
  fetchCurrentWeather
} from "../../services/apiClient";

import {
  loadNotifications,
  saveNotifications,
  createNotification,
  formatNotificationTime
} from "../../utils/notificationStorage";
import {
  evaluateEnvironmentalNotifications,
  loadNotificationEngineMeta,
  saveNotificationEngineMeta
} from "../../utils/notificationEngine";

import "../../styles/notifications.css";

const notificationIcons = {
  aqi: Wind,
  summary: ChartNoAxesCombined,
  weather: CloudSun,
  eco: Leaf
};

export default function NotificationCenter() {
  const { settings } = useSettings();

  const [notifications, setNotifications] = useState(loadNotifications);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [feedback, setFeedback] = useState("");
  const [storageError, setStorageError] = useState(false);

  const notificationsRef = useRef(notifications);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  const preferences = settings.notifications;
  const city = settings.location.city;
  const temperatureUnit = settings.appearance.temperatureUnit;

  const unreadCount = notifications.filter(item => !item.read).length;

  const visibleNotifications =
    filter === "unread"
      ? notifications.filter(item => !item.read)
      : notifications;

  function updateNotifications(updater) {
    const next = updater(notificationsRef.current);
    notificationsRef.current = next;
    setNotifications(next);
    setStorageError(!saveNotifications(next));
  }

  // Evaluate live environmental alerts locally with cooldown, deduplication, and demo/stale suppression
  useEffect(() => {
    const anyEnabled =
      preferences.aqiAlerts ||
      preferences.dailySummary ||
      preferences.weatherAlerts ||
      preferences.ecoReminders;

    if (!anyEnabled) {
      return undefined;
    }

    const controller = new AbortController();

    const preferencesSnapshot = {
      aqiAlerts: preferences.aqiAlerts,
      dailySummary: preferences.dailySummary,
      weatherAlerts: preferences.weatherAlerts,
      ecoReminders: preferences.ecoReminders,
      alertThreshold: preferences.alertThreshold
    };

    Promise.allSettled([
      fetchCurrentAqi(city, { signal: controller.signal }),
      fetchCurrentWeather(city, { signal: controller.signal })
    ]).then(([aqiRes, weatherRes]) => {
      if (controller.signal.aborted) return;

      const aqiData = aqiRes.status === "fulfilled" ? aqiRes.value : null;
      const weatherData =
        weatherRes.status === "fulfilled" ? weatherRes.value : null;

      const engineMeta = loadNotificationEngineMeta();
      const { generated, nextMeta } = evaluateEnvironmentalNotifications({
        city,
        aqiData,
        weatherData,
        preferences: preferencesSnapshot,
        temperatureUnit,
        existingNotifications: notificationsRef.current,
        engineMeta
      });

      saveNotificationEngineMeta(nextMeta);

      if (generated.length > 0) {
        updateNotifications(previous =>
          [...generated, ...previous].slice(0, 100)
        );
      }
    });

    return () => controller.abort();
  }, [
    city,
    temperatureUnit,
    preferences.aqiAlerts,
    preferences.dailySummary,
    preferences.weatherAlerts,
    preferences.ecoReminders,
    preferences.alertThreshold
  ]);

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  function markAsRead(id) {
    updateNotifications(previous =>
      previous.map(item => (item.id === id ? { ...item, read: true } : item))
    );
  }

  function markAllAsRead() {
    updateNotifications(previous =>
      previous.map(item => ({
        ...item,
        read: true
      }))
    );
  }

  function deleteNotification(id) {
    updateNotifications(previous => previous.filter(item => item.id !== id));
  }

  function clearNotifications() {
    if (!notificationsRef.current.length) return;

    const confirmed = window.confirm("Clear all notification history?");
    if (!confirmed) return;

    updateNotifications(() => []);
    setFeedback("Notification history cleared.");
  }

  function generateTestNotifications() {
    const generated = [];
    const threshold = preferences.alertThreshold;
    const simulatedAQI = Math.min(500, threshold + 45);

    if (preferences.aqiAlerts && simulatedAQI > threshold) {
      generated.push(
        createNotification({
          type: "aqi",
          title: "High AQI Alert (Demo)",
          message: `Simulated AQI of ${simulatedAQI} exceeds your configured threshold of ${threshold}.`,
          isDemo: true
        })
      );
    }

    if (preferences.dailySummary) {
      generated.push(
        createNotification({
          type: "summary",
          title: "Daily Air Quality Summary (Demo)",
          message: "This is a demonstration daily summary notification.",
          isDemo: true
        })
      );
    }

    if (preferences.weatherAlerts) {
      generated.push(
        createNotification({
          type: "weather",
          title: "Weather Advisory (Demo)",
          message:
            "This is a simulated weather advisory. No live weather event has been detected.",
          isDemo: true
        })
      );
    }

    if (preferences.ecoReminders) {
      generated.push(
        createNotification({
          type: "eco",
          title: "Eco Reminder (Demo)",
          message: "Consider public transport for your next journey.",
          isDemo: true
        })
      );
    }

    if (!generated.length) {
      setFeedback(
        "No test alerts generated. Check your notification preferences."
      );
      return;
    }

    updateNotifications(previous => [...generated, ...previous].slice(0, 100));
    setFilter("all");
    setFeedback(`${generated.length} demonstration preview(s) added.`);
  }

  return (
    <div className="notification-center" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className="notification-trigger"
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
        aria-controls="notification-dropdown"
        onClick={() => {
          setOpen(previous => !previous);
          setFeedback("");
        }}
      >
        <Bell size={22} />

        {unreadCount > 0 && (
          <span className="notification-count">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          id="notification-dropdown"
          className="notification-dropdown"
          aria-label="Notification centre"
        >
          <div className="notification-heading">
            <div>
              <h3>Notifications</h3>

              <p aria-live="polite">
                You have {unreadCount} unread notifications
              </p>
            </div>

            <button
              type="button"
              className="notification-icon-button"
              aria-label="Close notifications"
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
            >
              <X size={19} />
            </button>
          </div>

          <div className="notification-toolbar">
            <div className="notification-tabs">
              <button
                type="button"
                aria-pressed={filter === "all"}
                className={filter === "all" ? "active" : ""}
                onClick={() => setFilter("all")}
              >
                All
              </button>

              <button
                type="button"
                aria-pressed={filter === "unread"}
                className={filter === "unread" ? "active" : ""}
                onClick={() => setFilter("unread")}
              >
                Unread ({unreadCount})
              </button>
            </div>

            <button
              type="button"
              className="notification-mark-all"
              disabled={unreadCount === 0}
              onClick={markAllAsRead}
              title="Mark all as read"
              aria-label="Mark all as read"
            >
              <CheckCheck size={19} />
            </button>
          </div>

          <div className="notification-list">
            {visibleNotifications.map(item => {
              const Icon = notificationIcons[item.type] || Bell;

              return (
                <article
                  key={item.id}
                  className={`notification-item ${!item.read ? "unread" : ""}`}
                >
                  <button
                    type="button"
                    className="notification-item-main"
                    onClick={() => markAsRead(item.id)}
                    aria-label={`${item.title}, ${item.read ? "read" : "unread"}`}
                  >
                    <div className={`notification-type-icon ${item.type}`}>
                      <Icon size={21} />
                    </div>

                    <div className="notification-item-content">
                      <strong>{item.title}</strong>

                      <p>{item.message}</p>

                      <small>
                        {formatNotificationTime(item.createdAt)}
                        {item.isDemo
                          ? " · Demo"
                          : item.isEstimated
                            ? " · Model Estimate"
                            : " · Live Check"}
                      </small>
                    </div>

                    {!item.read && <span className="notification-unread-dot" />}
                  </button>

                  <button
                    type="button"
                    className="notification-delete"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => deleteNotification(item.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </article>
              );
            })}

            {visibleNotifications.length === 0 && (
              <div className="notification-empty">
                <div className="notification-empty-icon">
                  <BellOff size={30} />
                </div>

                <h4>You're all caught up</h4>

                <p>No notifications to display.</p>
              </div>
            )}
          </div>

          <div className="notification-footer">
            <div className="notification-demo-note">
              <Bell size={17} />

              <span>
                Evaluated locally from live {city} conditions (with cooldown &
                demo suppression). Use Preview below for sample alerts.
              </span>
            </div>

            <button
              type="button"
              className="notification-test-button"
              onClick={generateTestNotifications}
            >
              <FlaskConical size={17} />
              Preview Demo Notifications
            </button>

            {feedback && (
              <p className="notification-feedback" role="status">
                {feedback}
              </p>
            )}

            {storageError && (
              <p role="alert">Notification history could not be saved.</p>
            )}

            <div className="notification-footer-actions">
              <Link
                to="/settings#notifications"
                onClick={() => setOpen(false)}
              >
                <Settings size={16} />
                Preferences
              </Link>

              <button
                type="button"
                disabled={!notifications.length}
                onClick={clearNotifications}
              >
                <Trash2 size={16} />
                Clear all
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
