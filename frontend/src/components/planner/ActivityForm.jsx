
import { useState } from "react";
import { Plus, Save, X } from "lucide-react";

import { activityTypes } from "../../data/plannerData";

export default function ActivityForm({
  activity,
  onSave,
  onCancel
}) {
  const [title, setTitle] = useState(
    activity?.title || ""
  );

  const [type, setType] = useState(
    activity?.type || "walking"
  );

  const [time, setTime] = useState(
    activity?.time || "14:00"
  );

  const [duration, setDuration] = useState(
    activity?.duration || 30
  );

  function handleSubmit(event) {
    event.preventDefault();

    if (
      !title.trim() ||
      !time ||
      Number(duration) < 5 ||
      Number(duration) > 480
    ) {
      return;
    }

    onSave({
      title: title.trim(),
      type,
      time,
      duration: Number(duration)
    });
  }

  return (
    <section className="activity-form-card">

      <div className="planner-section-heading">
        <h2>
          {activity ? "Edit Activity" : "Add Activity"}
        </h2>

        <button
          type="button"
          className="planner-icon-button"
          onClick={onCancel}
          aria-label="Close activity form"
        >
          <X size={20} />
        </button>
      </div>

      <form
        className="activity-form"
        onSubmit={handleSubmit}
      >

        <label>
          Activity Name

          <input
            id="planner-activity-title"
            name="activityTitle"
            type="text"
            placeholder="e.g. Afternoon walk"
            value={title}
            maxLength={80}
            onChange={e => setTitle(e.target.value)}
            required
          />
        </label>

        <label>
          Activity Type

          <select
            id="planner-activity-type"
            name="activityType"
            value={type}
            onChange={e => setType(e.target.value)}
          >
            {activityTypes.map(item => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <div className="activity-form-row">

          <label>
            Starting Time

            <input
              id="planner-activity-time"
              name="activityTime"
              type="time"
              value={time}
              onChange={e => setTime(e.target.value)}
              required
            />
          </label>

          <label>
            Duration (minutes)

            <input
              id="planner-activity-duration"
              name="activityDuration"
              type="number"
              min="5"
              max="480"
              step="5"
              value={duration}
              onChange={e => setDuration(e.target.value)}
              required
            />
          </label>

        </div>

        <div className="activity-form-actions">

          <button
            type="button"
            className="planner-secondary-button"
            onClick={onCancel}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="planner-primary-button"
          >
            {activity
              ? <Save size={18} />
              : <Plus size={18} />}

            {activity ? "Save Changes" : "Add Activity"}
          </button>

        </div>

      </form>

    </section>
  );
}
