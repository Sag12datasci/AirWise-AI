import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef
} from "react";

import SettingsContext from "./SettingsContext";

import {
  loadSettings,
  saveSettings,
  updateSetting,
  getDefaultSettings,
  normalizeSettings
} from "../utils/settingsStorage";
import {
  applyThemeToDocument,
  getSystemPrefersDark,
  getSystemPrefersReducedMotion,
  subscribeToSystemTheme,
  subscribeToReducedMotion
} from "../utils/theme";

export default function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(loadSettings);
  const [systemPrefersDark, setSystemPrefersDark] = useState(getSystemPrefersDark);
  const [systemReducedMotion, setSystemReducedMotion] = useState(
    getSystemPrefersReducedMotion
  );

  const settingsRef = useRef(settings);

  const [storageError, setStorageError] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const unsubTheme = subscribeToSystemTheme(prefersDark => {
      setSystemPrefersDark(prefersDark);
    });
    const unsubMotion = subscribeToReducedMotion(prefersReduced => {
      setSystemReducedMotion(prefersReduced);
    });
    return () => {
      unsubTheme();
      unsubMotion();
    };
  }, []);

  const effectiveReducedMotion =
    Boolean(settings.appearance.reducedMotion) || systemReducedMotion;

  const resolvedTheme = useMemo(
    () =>
      applyThemeToDocument(settings.appearance.theme, {
        systemPrefersDark,
        reducedMotion: effectiveReducedMotion
      }),
    [
      settings.appearance.theme,
      effectiveReducedMotion,
      systemPrefersDark
    ]
  );

  const changeSetting = useCallback((category, key, value) => {
    const nextSettings = updateSetting(
      settingsRef.current,
      category,
      key,
      value
    );

    if (nextSettings === settingsRef.current) {
      return;
    }

    settingsRef.current = nextSettings;
    const success = saveSettings(nextSettings);

    setSettings(nextSettings);
    setStorageError(!success);
    setSaved(success);
  }, []);

  const replaceSettings = useCallback(candidateSettings => {
    const normalized = normalizeSettings(candidateSettings);
    settingsRef.current = normalized;
    const success = saveSettings(normalized);
    setSettings(normalized);
    setStorageError(!success);
    setSaved(success);
    return success;
  }, []);

  const reloadSettings = useCallback(() => {
    const loaded = loadSettings();
    settingsRef.current = loaded;
    setSettings(loaded);
    setStorageError(false);
    return loaded;
  }, []);

  const resetPreferences = useCallback(() => {
    const defaults = getDefaultSettings();

    settingsRef.current = defaults;
    const success = saveSettings(defaults);

    setSettings(defaults);
    setStorageError(!success);
    setSaved(success);
  }, []);

  const contextValue = useMemo(
    () => ({
      settings,
      resolvedTheme,
      reducedMotion: effectiveReducedMotion,
      storageError,
      saved,
      changeSetting,
      replaceSettings,
      reloadSettings,
      resetPreferences
    }),
    [
      settings,
      resolvedTheme,
      effectiveReducedMotion,
      storageError,
      saved,
      changeSetting,
      replaceSettings,
      reloadSettings,
      resetPreferences
    ]
  );

  return (
    <SettingsContext.Provider value={contextValue}>
      {children}
    </SettingsContext.Provider>
  );
}
