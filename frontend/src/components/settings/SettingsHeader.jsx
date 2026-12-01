
import {
  Settings,
  ShieldCheck,
  Leaf
} from "lucide-react";

export default function SettingsHeader() {
  return (
    <header className="settings-header">

      <div className="settings-header-main">

        <div>
          <h1>Settings</h1>

          <p>
            Personalize your atmospheric experience.
          </p>
        </div>

        <div className="settings-header-icon">
          <Settings size={28} />
        </div>

      </div>

      <div className="settings-header-meta">

        <span>
          <Leaf size={16} />
          Personalized Experience
        </span>

        <span>
          <ShieldCheck size={16} />
          Local Preferences
        </span>

      </div>

    </header>
  );
}
