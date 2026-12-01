
import {
  Leaf,
  Info,
  Code2,
  Database,
  Globe,
  ShieldCheck,
  Layers
} from "lucide-react";

import {
  applicationInfo
} from "../../data/settingsData";

export default function AboutApplication() {
  const details = [
    {
      label: "Application Version",
      value: applicationInfo.version,
      icon: Code2
    },
    {
      label: "Development Stage",
      value: applicationInfo.developmentStage,
      icon: Layers
    },
    {
      label: "Data Mode",
      value: applicationInfo.dataMode,
      icon: Database
    },
    {
      label: "AQI Standard",
      value: applicationInfo.aqiStandard,
      icon: Globe
    }
  ];

  return (
    <section className="settings-card">

      <div className="settings-section-heading">

        <div>
          <h2>About AirWise AI</h2>

          <p>
            Application information and transparency
          </p>
        </div>

        <Info size={24} />

      </div>

      <div className="settings-about-hero">

        <div className="settings-about-logo">
          <Leaf size={42} />
        </div>

        <h2>{applicationInfo.name}</h2>

        <span>{applicationInfo.tagline}</span>

        <p>{applicationInfo.description}</p>

        <div className="settings-version-badge">
          Version {applicationInfo.version}
        </div>

      </div>

      <div className="settings-about-details">

        {details.map(detail => {
          const Icon = detail.icon;

          return (
            <div
              className="settings-about-row"
              key={detail.label}
            >

              <div className="settings-about-label">

                <Icon size={19} />

                <span>{detail.label}</span>

              </div>

              <strong>{detail.value}</strong>

            </div>
          );
        })}

      </div>

      <div className="settings-about-stack">

        <h3>Frontend Technologies</h3>

        <div className="settings-tech-tags">

          {[
            "React",
            "Vite",
            "JavaScript",
            "Leaflet",
            "OpenStreetMap",
            "Recharts",
            "Lucide React"
          ].map(technology => (

            <span key={technology}>
              {technology}
            </span>

          ))}

        </div>

      </div>

      <div className="settings-info-note">

        <ShieldCheck size={18} />

        <span>
          AirWise AI provides India CPCB-style air
          quality estimates and weather data via
          Open-Meteo (CC BY 4.0) alongside clearly
          labelled demonstration modules for indoor
          sensors and historical analytics. It should
          not replace official CPCB alerts or
          professional medical advice.
        </span>

      </div>

      <div className="settings-about-footer">

        <Leaf size={17} />

        <span>
          Built for a healthier and more sustainable future.
        </span>

      </div>

    </section>
  );
}
