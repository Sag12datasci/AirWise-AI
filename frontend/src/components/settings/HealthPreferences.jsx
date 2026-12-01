
import {
  HeartPulse,
  ShieldCheck,
  Activity,
  Info
} from "lucide-react";

import {
  sensitivityOptions,
  activityOptions
} from "../../data/settingsData";

export default function HealthPreferences({
  health,
  onChange
}) {
  return (
    <section className="settings-card">

      <div className="settings-section-heading">

        <div>
          <h2>Health Preferences</h2>

          <p>
            Customize your preferred air quality guidance
          </p>
        </div>

        <HeartPulse size={24} />

      </div>

      <fieldset className="settings-fieldset">

        <legend>Air Pollution Sensitivity</legend>

        <div className="settings-sensitivity-grid">

          {sensitivityOptions.map(option => (

            <label
              key={option.id}
              className={
                `settings-choice-card ${
                  health.sensitivity === option.id
                    ? "active"
                    : ""
                }`
              }
            >

              <div className="settings-choice-heading">

                <ShieldCheck size={22} />

                <input
                  id={`health-sensitivity-${option.id}`}
                  type="radio"
                  name="air-sensitivity"
                  value={option.id}
                  checked={
                    health.sensitivity === option.id
                  }
                  onChange={() =>
                    onChange("sensitivity", option.id)
                  }
                />

              </div>

              <strong>{option.label}</strong>

              <p>{option.description}</p>

            </label>

          ))}

        </div>

      </fieldset>

      <label className="settings-field">

        <span>Usual Outdoor Activity Level</span>

        <select
          id="settings-outdoor-activity"
          name="outdoorActivity"
          value={health.outdoorActivity}
          onChange={event =>
            onChange(
              "outdoorActivity",
              event.target.value
            )
          }
        >
          {activityOptions.map(option => (
            <option
              key={option.id}
              value={option.id}
            >
              {option.label}
            </option>
          ))}
        </select>

      </label>

      <div className="settings-option-row">

        <div className="settings-option-content">

          <div className="settings-feature-icon">
            <Activity size={21} />
          </div>

          <div>
            <h3>Extra Cautious Guidance</h3>

            <p>
              Prefer conservative exposure recommendations
            </p>
          </div>

        </div>

        <button
          type="button"
          role="switch"
          aria-label="Extra cautious guidance"
          aria-checked={health.sensitiveGroup}
          className={
            `settings-switch ${
              health.sensitiveGroup ? "active" : ""
            }`
          }
          onClick={() =>
            onChange(
              "sensitiveGroup",
              !health.sensitiveGroup
            )
          }
        >
          <span />
        </button>

      </div>

      <div className="settings-info-note">

        <Info size={18} />

        <span>
          These optional preferences are stored locally and are
          only shared with Gemini AI when you enable preference
          sharing in the AI Assistant. AirWise AI does not
          provide medical diagnoses or replace professional
          medical advice.
        </span>

      </div>

    </section>
  );
}
