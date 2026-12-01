import { availableCities } from "./settingsData";

const pages = [
  {
    id: "dashboard",
    title: "Dashboard",
    description: "Overview of air quality",
    icon: "dashboard",
    path: "/",
    keywords: "home overview aqi weather pollution"
  },
  {
    id: "map",
    title: "Live AQI Map",
    description: "Explore monitoring locations",
    icon: "map",
    path: "/map",
    keywords: "map station location pollution"
  },
  {
    id: "assistant",
    title: "AI Assistant",
    description: "Ask questions about air quality",
    icon: "bot",
    path: "/assistant",
    keywords: "ai chatbot chat help questions"
  },
  {
    id: "planner",
    title: "Daily Planner",
    description: "Plan your daily activities",
    icon: "calendar",
    path: "/planner",
    keywords: "schedule routine outdoor activity"
  },
  {
    id: "indoor",
    title: "Indoor Air",
    description: "Manage indoor air quality",
    icon: "house",
    path: "/indoor",
    keywords: "room ventilation purifier home"
  },
  {
    id: "eco",
    title: "Eco Impact",
    description: "Track environmental impact",
    icon: "leaf",
    path: "/eco",
    keywords: "carbon emission sustainability green"
  },
  {
    id: "analytics",
    title: "Analytics",
    description: "Historical air quality trends",
    icon: "chart",
    path: "/analytics",
    keywords: "history graph statistics report csv"
  },
  {
    id: "settings",
    title: "Settings",
    description: "Manage your preferences",
    icon: "settings",
    path: "/settings",
    keywords: "profile notification theme privacy"
  }
];

const features = [
  {
    id: "carbon-calculator",
    title: "Carbon Calculator",
    description: "Calculate transport emissions",
    icon: "calculator",
    path: "/eco",
    keywords: "carbon transport journey emissions"
  },
  {
    id: "health-advisory",
    title: "Health Advisory",
    description: "Air quality recommendations",
    icon: "heart",
    path: "/",
    keywords: "health safety mask outdoor"
  },
  {
    id: "journey-history",
    title: "Journey History",
    description: "View recorded journeys",
    icon: "route",
    path: "/eco",
    keywords: "travel history transport saved"
  },
  {
    id: "pollutant-analysis",
    title: "Pollutant Analysis",
    description: "Explore pollutant trends",
    icon: "chart",
    path: "/analytics",
    keywords: "pm2.5 pm10 no2 so2 co o3"
  },
  {
    id: "export-data",
    title: "Export Analytics",
    description: "Download air quality records",
    icon: "download",
    path: "/analytics",
    keywords: "csv download export report"
  },
  {
    id: "notification-settings",
    title: "Notification Settings",
    description: "Manage alert preferences",
    icon: "bell",
    path: "/settings",
    keywords: "alert notifications threshold"
  },
  {
    id: "eco-challenges",
    title: "Eco Challenges",
    description: "Build sustainable habits",
    icon: "leaf",
    path: "/eco",
    keywords: "challenge green points xp"
  }
];

export const searchItems = [
  ...pages.map(item => ({
    ...item,
    type: "page",
    category: "Pages"
  })),

  ...features.map(item => ({
    ...item,
    type: "feature",
    category: "Features"
  })),

  ...availableCities.map(city => ({
    id: `city-${city.id}`,
    title: city.name,
    description: `${city.country} · Switch preferred city`,
    icon: "pin",
    type: "city",
    category: "Cities",
    city: city.name,
    country: city.country,
    keywords: "city location india"
  }))
];

export function searchApplication(query) {
  const normalized = query.trim().toLowerCase();

  if (!normalized) {
    return searchItems
      .filter(item => item.type === "page")
      .slice(0, 5);
  }

  const words = normalized.split(/\s+/);

  return searchItems
    .map(item => {
      const title = item.title.toLowerCase();

      const content = [
        item.title,
        item.description,
        item.category,
        item.keywords
      ].join(" ").toLowerCase();

      const matches = words.every(word =>
        content.includes(word)
      );

      let score = 0;

      if (matches) {
        score = 10;

        if (title.includes(normalized)) {
          score += 30;
        }

        if (title.startsWith(normalized)) {
          score += 50;
        }

        if (title === normalized) {
          score += 100;
        }
      }

      return { ...item, score };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 15);
}
