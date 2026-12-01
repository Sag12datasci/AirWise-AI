
import {
  Footprints,
  Wind,
  Leaf,
  Bike
} from "lucide-react";
import useSettings from "../../hooks/useSettings";

export default function LifestyleRecommendations() {
  const { resolvedTheme } = useSettings();
  const isDark = resolvedTheme === "dark";

  const recommendations = [
    {
      title: "Outdoor Activities",
      description:
        "Check local AQI before planning outdoor exercise.",
      icon: Footprints,
      color: isDark ? "#86EFAC" : "#65B741",
      background: isDark ? "#1B3626" : "#E8F8EE"
    },
    {
      title: "Home Ventilation",
      description:
        "Open windows when outdoor air quality is favourable.",
      icon: Wind,
      color: isDark ? "#4ED3C6" : "#0D858C",
      background: isDark ? "#1F444A" : "#DDF7F1"
    },
    {
      title: "Cleaner Indoor Air",
      description:
        "Reduce indoor smoke and unnecessary aerosol use.",
      icon: Leaf,
      color: isDark ? "#86EFAC" : "#65B741",
      background: isDark ? "#1B3626" : "#E8F8EE"
    },
    {
      title: "Sustainable Travel",
      description:
        "Choose walking, cycling or public transport when practical.",
      icon: Bike,
      color: isDark ? "#7DD3FC" : "#438DC9",
      background: isDark ? "#1B3344" : "#E1F3FF"
    }
  ];

  return (
    <section className="lifestyle-section">

      <div className="section-heading">
        <div>
          <h2>Smart Lifestyle Recommendations</h2>
          <p>Small changes for healthier everyday living.</p>
        </div>
        <Leaf size={22} color="#65B741" />
      </div>

      <div className="lifestyle-grid">

        {recommendations.map(({
          title,
          description,
          icon: Icon,
          color,
          background
        }) => (
          <article className="lifestyle-card" key={title}>

            <div
              className="lifestyle-icon"
              style={{ color, background }}
            >
              <Icon size={25} />
            </div>

            <h3>{title}</h3>
            <p>{description}</p>

          </article>
        ))}

      </div>
    </section>
  );
}
