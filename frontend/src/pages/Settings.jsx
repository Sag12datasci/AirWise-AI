
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";

import SettingsHeader from
  "../components/settings/SettingsHeader";

import ProfileSettings from
  "../components/settings/ProfileSettings";

import LocationSettings from
  "../components/settings/LocationSettings";

import HealthPreferences from
  "../components/settings/HealthPreferences";

import NotificationSettings from
  "../components/settings/NotificationSettings";

import AppearanceSettings from
  "../components/settings/AppearanceSettings";

import DataPrivacySettings from
  "../components/settings/DataPrivacySettings";

import AboutApplication from
  "../components/settings/AboutApplication";

import useSettings from "../hooks/useSettings";

import "../styles/settings.css";

export default function Settings() {
  const location = useLocation();

  const {
    settings,
    storageError,
    saved,
    changeSetting,
    reloadSettings,
    resetPreferences
  } = useSettings();

  // Automatically scroll to the requested section
  useEffect(() => {
    if (!location.hash) return;

    const sectionId = location.hash.slice(1);

    const frame = requestAnimationFrame(() => {
      const section = document.getElementById(sectionId);

      if (section) {
        const reducedMotion =
          settings.appearance.reducedMotion ||
          window.matchMedia(
            "(prefers-reduced-motion: reduce)"
          ).matches;

        section.scrollIntoView({
          behavior: reducedMotion ? "instant" : "smooth",
          block: "start"
        });
      }
    });

    return () => cancelAnimationFrame(frame);

  }, [
    location.hash,
    location.key,
    settings.appearance.reducedMotion
  ]);

  return (
    <section className="settings-page">

      <SettingsHeader />

      {saved && (
        <div
          className="settings-saved-status"
          role="status"
        >
          <CheckCircle2 size={17} />
          Preferences saved locally
        </div>
      )}

      {storageError && (
        <p
          className="settings-storage-error"
          role="alert"
        >
          Your preferences could not be saved.
          Changes may be lost after refreshing.
        </p>
      )}

      <div id="profile" className="settings-anchor">

        <ProfileSettings
          profile={settings.profile}
          onChange={(key, value) =>
            changeSetting("profile", key, value)
          }
        />

      </div>

      <div id="location" className="settings-anchor">

        <LocationSettings
          location={settings.location}
          onChange={(key, value) =>
            changeSetting("location", key, value)
          }
        />

      </div>

      <div id="health" className="settings-anchor">

        <HealthPreferences
          health={settings.health}
          onChange={(key, value) =>
            changeSetting("health", key, value)
          }
        />

      </div>

      <div id="notifications" className="settings-anchor">

        <NotificationSettings
          notifications={settings.notifications}
          onChange={(key, value) =>
            changeSetting("notifications", key, value)
          }
        />

      </div>

      <div id="appearance" className="settings-anchor">

        <AppearanceSettings
          appearance={settings.appearance}
          onChange={(key, value) =>
            changeSetting("appearance", key, value)
          }
        />

      </div>

      <div id="privacy" className="settings-anchor">

        <DataPrivacySettings
          settings={settings}
          onReset={resetPreferences}
          onImported={reloadSettings}
        />

      </div>

      <div id="about" className="settings-anchor">

        <AboutApplication />

      </div>

    </section>
  );
}
