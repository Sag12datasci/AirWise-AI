import { useState, useRef } from "react";

import PlannerHeader from "../components/planner/PlannerHeader";
import HourlyForecast from "../components/planner/HourlyForecast";
import BestActivityWindow from "../components/planner/BestActivityWindow";
import ActivityForm from "../components/planner/ActivityForm";
import ActivityTimeline from "../components/planner/ActivityTimeline";
import ExposureSummary from "../components/planner/ExposureSummary";
import EnvironmentStatusBanner from "../components/common/EnvironmentStatusBanner";

import useSettings from "../hooks/useSettings";
import { useForecastEnvironment } from "../hooks/useEnvironmentData";

import {
  loadActivities,
  saveActivities,
  createActivity
} from "../utils/plannerStorage";

import "../styles/planner.css";

export default function DailyPlanner() {
  const { settings } = useSettings();
  const { city, country } = settings.location;

  const {
    data: forecastPayload,
    loading,
    error,
    retry
  } = useForecastEnvironment(city);

  const [activities, setActivities] = useState(
    loadActivities
  );

  const [formOpen, setFormOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState(null);
  const [storageError, setStorageError] = useState(false);

  const activitiesRef = useRef(activities);

  const hourlyForecast = forecastPayload?.hourly || [];
  const metadata = forecastPayload?.metadata || null;
  const timeZone = forecastPayload?.timezone || "Asia/Kolkata";
  const locationLabel = `${forecastPayload?.city || city}, ${forecastPayload?.country || country}`;

  function updateActivities(updater) {
    const next = updater(activitiesRef.current);
    activitiesRef.current = next;
    setActivities(next);
    setStorageError(!saveActivities(next));
  }

  function handleAdd() {
    setEditingActivity(null);
    setFormOpen(true);
  }

  function handleEdit(activity) {
    setEditingActivity(activity);
    setFormOpen(true);
  }

  function handleCancel() {
    setFormOpen(false);
    setEditingActivity(null);
  }

  function handleSave(data) {
    if (editingActivity) {
      updateActivities(previous =>
        previous.map(activity =>
          activity.id === editingActivity.id
            ? { ...activity, ...data }
            : activity
        )
      );
    } else {
      updateActivities(previous => [
        ...previous,
        createActivity(data)
      ]);
    }

    handleCancel();
  }

  function handleDelete(id) {
    if (!window.confirm("Delete this activity?")) {
      return;
    }

    updateActivities(previous =>
      previous.filter(activity => activity.id !== id)
    );

    if (editingActivity?.id === id) {
      handleCancel();
    }
  }

  function handleToggle(id) {
    updateActivities(previous =>
      previous.map(activity =>
        activity.id === id
          ? {
              ...activity,
              completed: !activity.completed
            }
          : activity
      )
    );
  }

  return (
    <section className="daily-planner-page">
      <PlannerHeader
        location={locationLabel}
        timeZone={timeZone}
        metadata={metadata}
        loading={loading}
      />

      <EnvironmentStatusBanner
        loading={loading}
        error={error}
        metadata={metadata}
        onRetry={retry}
        loadingText={`Loading hourly AQI forecast for ${city}...`}
      />

      {storageError && (
        <p className="activity-warning" role="alert">
          Activities could not be saved on this device.
        </p>
      )}

      <BestActivityWindow
        forecast={hourlyForecast}
        timeZone={timeZone}
        metadata={metadata}
        loading={loading}
      />

      <HourlyForecast
        forecast={hourlyForecast}
        timeZone={timeZone}
        metadata={metadata}
        loading={loading}
      />

      {formOpen && (
        <ActivityForm
          key={editingActivity?.id || "new"}
          activity={editingActivity}
          onSave={handleSave}
          onCancel={handleCancel}
        />
      )}

      <ActivityTimeline
        activities={activities}
        forecast={hourlyForecast}
        timeZone={timeZone}
        metadata={metadata}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onToggle={handleToggle}
      />

      <ExposureSummary activities={activities} />
    </section>
  );
}
