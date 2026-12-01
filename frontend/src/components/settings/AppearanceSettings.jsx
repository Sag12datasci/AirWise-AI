
import {
  Palette,
  Sun,
  Moon,
  Monitor,
  Accessibility,
  Info
} from "lucide-react";

import {
  themeOptions,
  temperatureOptions
} from "../../data/settingsData";

const themeIcons = {
  light: Sun,
  dark: Moon,
  system: Monitor
};

export default function AppearanceSettings({
  appearance,
  onChange
}) {
  return (
    <section className="settings-card">

      <div className="settings-section-heading">

        <div>
          <h2>Appearance</h2>
          <p>Personalize your AirWise AI interface</p>
        </div>

        <Palette size={24} />

      </div>

      <fieldset className="settings-fieldset">

        <legend>Preferred Theme</legend>

        <div className="settings-theme-grid">

          {themeOptions.map(option => {
            const Icon = themeIcons[option.id];

            return (
              <label
                key={option.id}
                className={
                  `settings-theme-card ${
                    appearance.theme === option.id
                      ? "active"
                      : ""
                  }`
                }
              >

                <div
                  className={
                    `settings-theme-preview ${option.id}`
                  }
                >

                  <div className="settings-mini-sidebar" />

                  <div className="settings-mini-content">
                    <div className="settings-mini-header" />

                    <div className="settings-mini-cards">
                      <span />
                      <span />
                    </div>

                    <div className="settings-mini-chart" />
                  </div>

                </div>

                <div className="settings-theme-label">

                  <Icon size={18} />

                  <strong>{option.label}</strong>

                  <input
                    id={`appearance-theme-${option.id}`}
                    type="radio"
                    name="appearance-theme"
                    checked={
                      appearance.theme === option.id
                    }
                    onChange={() =>
                      onChange("theme", option.id)
                    }
                  />

                </div>

              </label>
            );
          })}

        </div>

      </fieldset>

      <label className="settings-field">

        <span>Preferred Temperature Unit</span>

        <select
          id="settings-temperature-unit"
          name="temperatureUnit"
          value={appearance.temperatureUnit}
          onChange={event =>
            onChange(
              "temperatureUnit",
              event.target.value
            )
          }
        >
          {temperatureOptions.map(option => (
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
            <Accessibility size={21} />
          </div>

          <div>
            <h3>Reduce Motion</h3>

            <p>
              Minimize CSS animations and transitions
            </p>
          </div>

        </div>

        <button
          type="button"
          role="switch"
          aria-label="Reduce motion"
          aria-checked={appearance.reducedMotion}
          className={
            `settings-switch ${
              appearance.reducedMotion ? "active" : ""
            }`
          }
          onClick={() =>
            onChange(
              "reducedMotion",
              !appearance.reducedMotion
            )
          }
        >
          <span />
        </button>

      </div>

      <div className="settings-info-note">

        <Info size={18} />

        <span>
          Theme (Light, Dark, or System), temperature unit
          (°C or °F), and reduced motion preferences are
          saved locally and applied immediately across the
          application.
        </span>

      </div>

    </section>
  );
}
