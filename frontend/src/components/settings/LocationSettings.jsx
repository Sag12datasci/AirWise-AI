import { useState } from "react";
import {
  MapPin,
  Globe,
  LocateFixed,
  Info,
  LoaderCircle
} from "lucide-react";

import { availableCities } from "../../data/settingsData";
import { requestBrowserCity } from "../../utils/geolocation";

export default function LocationSettings({
  location,
  onChange
}) {
  const [detecting, setDetecting] = useState(false);
  const [geoStatus, setGeoStatus] = useState(null);

  async function handleDetectLocation() {
    if (detecting) return;
    setDetecting(true);
    setGeoStatus(null);

    const result = await requestBrowserCity({ cities: availableCities });
    setDetecting(false);

    if (result.status === "matched" && result.city) {
      onChange("city", result.city.name);
      onChange("useCurrentLocation", true);
      setGeoStatus({ tone: "success", text: result.message });
    } else {
      onChange("useCurrentLocation", false);
      setGeoStatus({ tone: "warning", text: result.message });
    }
  }

  return (
    <section className="settings-card">
      <div className="settings-section-heading">
        <div>
          <h2>Location Preferences</h2>
          <p>Manage your preferred monitoring location</p>
        </div>

        <MapPin size={24} />
      </div>

      <div className="settings-location-preview">
        <div className="settings-feature-icon">
          <MapPin size={26} />
        </div>

        <div>
          <span>Preferred Location</span>

          <h3>
            {location.city}, {location.country}
          </h3>
        </div>
      </div>

      <div className="settings-form-grid">
        <label className="settings-field">
          <span>Default City</span>

          <select
            id="settings-default-city"
            name="defaultCity"
            value={location.city}
            onChange={event => {
              onChange("city", event.target.value);
              onChange("useCurrentLocation", false);
              setGeoStatus(null);
            }}
          >
            {availableCities.map(city => (
              <option key={city.id} value={city.name}>
                {city.name}
              </option>
            ))}
          </select>
        </label>

        <label className="settings-field">
          <span>Country</span>

          <div className="settings-input-wrapper">
            <Globe size={18} />

            <input
              id="settings-country"
              name="country"
              type="text"
              autoComplete="country-name"
              value={location.country}
              readOnly
            />
          </div>
        </label>
      </div>

      <div className="settings-option-row settings-location-action-row">
        <div className="settings-option-content">
          <div className="settings-feature-icon" aria-hidden="true">
            <LocateFixed size={21} />
          </div>

          <div>
            <h3>Use Current Location</h3>

            <p>
              One-time browser check to match the nearest supported Indian city
            </p>
          </div>
        </div>

        <button
          type="button"
          className="settings-action-button"
          onClick={handleDetectLocation}
          disabled={detecting}
          aria-busy={detecting}
        >
          {detecting ? (
            <LoaderCircle size={16} className="env-spinner" aria-hidden="true" />
          ) : (
            <LocateFixed size={16} aria-hidden="true" />
          )}
          {detecting ? "Detecting..." : "Detect Location"}
        </button>
      </div>

      {geoStatus && (
        <p
          className={`settings-geo-status ${geoStatus.tone}`}
          role={geoStatus.tone === "warning" ? "alert" : "status"}
          aria-live="polite"
        >
          {geoStatus.text}
        </p>
      )}

      <div className="settings-info-note">
        <Info size={18} />

        <span>
          Location is requested only when you click Detect Location. Coordinates
          are matched locally to the nearest of our 8 supported Indian cities and
          are never stored or sent to Gemini AI.
        </span>
      </div>
    </section>
  );
}
