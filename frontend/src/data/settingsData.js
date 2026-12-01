export const defaultSettings = {
  profile: {
    name: "",
    email: ""
  },

  location: {
    city: "Kolkata",
    country: "India",
    useCurrentLocation: false
  },

  health: {
    sensitivity: "general",
    outdoorActivity: "moderate",
    sensitiveGroup: false
  },

  notifications: {
    aqiAlerts: true,
    dailySummary: false,
    weatherAlerts: false,
    ecoReminders: false,
    alertThreshold: 200
  },

  appearance: {
    theme: "light",
    temperatureUnit: "celsius",
    reducedMotion: false
  }
};

export const availableCities = [
  { id: "kolkata", name: "Kolkata", country: "India", latitude: 22.5726, longitude: 88.3639 },
  { id: "delhi", name: "Delhi", country: "India", latitude: 28.6139, longitude: 77.209 },
  { id: "mumbai", name: "Mumbai", country: "India", latitude: 19.076, longitude: 72.8777 },
  { id: "bengaluru", name: "Bengaluru", country: "India", latitude: 12.9716, longitude: 77.5946 },
  { id: "chennai", name: "Chennai", country: "India", latitude: 13.0827, longitude: 80.2707 },
  { id: "hyderabad", name: "Hyderabad", country: "India", latitude: 17.385, longitude: 78.4867 },
  { id: "pune", name: "Pune", country: "India", latitude: 18.5204, longitude: 73.8567 },
  { id: "ahmedabad", name: "Ahmedabad", country: "India", latitude: 23.0225, longitude: 72.5714 }
];

export const sensitivityOptions = [
  {
    id: "general",
    label: "General",
    description: "Standard air quality guidance"
  },
  {
    id: "moderate",
    label: "Moderately Sensitive",
    description: "More cautious air quality recommendations"
  },
  {
    id: "high",
    label: "Highly Sensitive",
    description: "Extra cautious exposure recommendations"
  }
];

export const activityOptions = [
  { id: "low", label: "Low Activity" },
  { id: "moderate", label: "Moderate Activity" },
  { id: "high", label: "High Activity" }
];

export const themeOptions = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System Default" }
];

export const temperatureOptions = [
  { id: "celsius", label: "Celsius (°C)" },
  { id: "fahrenheit", label: "Fahrenheit (°F)" }
];

export const alertThresholdOptions = [
  { value: 100, label: "Above AQI 100" },
  { value: 200, label: "Above AQI 200" },
  { value: 300, label: "Above AQI 300" },
  { value: 400, label: "Above AQI 400" }
];

export const applicationInfo = {
  name: "AirWise AI",
  tagline: "Atmospheric Intelligence",
  version: "1.0.0",
  aqiStandard: "India CPCB",
  developmentStage: "Live Environmental Integration",
  dataMode: "Open-Meteo CAMS / Weather + Demo Indoor & Analytics",
  description:
    "An urban air quality assistant providing India CPCB-aligned air quality estimates, weather forecasts, and planning tools."
};
