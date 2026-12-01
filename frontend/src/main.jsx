import { loadSettings } from "./utils/settingsStorage";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import SettingsProvider from "./context/SettingsProvider";

const initialSettings = loadSettings();

document.documentElement.dataset.reducedMotion =
  String(initialSettings.appearance.reducedMotion);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <SettingsProvider>
      <App />
    </SettingsProvider>
  </StrictMode>
);
