
export const dashboardData = {
  location: "Kolkata, India",
  isDemo: true,
  aqiStandard: "India CPCB",

  airQuality: {
    aqi: 32,
    status: "Good",
    dominantPollutant: "PM2.5",
    description: "Air pollution levels are low in this sample.",
    color: "#65B741"
  },

  weather: {
    temperature: 26,
    humidity: 64,
    windSpeed: 12,
    uvIndex: 3
  },

  pollutants: [
    { name: "PM2.5", value: 19, unit: "µg/m³" },
    { name: "PM10", value: 28, unit: "µg/m³" },
    { name: "NO₂", value: 14, unit: "µg/m³" },
    { name: "O₃", value: 24, unit: "µg/m³" },
    { name: "CO", value: 0.4, unit: "mg/m³" },
    { name: "SO₂", value: 5, unit: "µg/m³" }
  ],

  hourlyTrend: [
    { time: "06 AM", aqi: 48 },
    { time: "08 AM", aqi: 42 },
    { time: "10 AM", aqi: 36 },
    { time: "12 PM", aqi: 32 },
    { time: "02 PM", aqi: 35 },
    { time: "04 PM", aqi: 40 },
    { time: "06 PM", aqi: 46 },
    { time: "08 PM", aqi: 38 }
  ],

  forecast: [
    { day: "Today", aqi: 32 },
    { day: "Tomorrow", aqi: 42 },
    { day: "Day 3", aqi: 38 },
    { day: "Day 4", aqi: 55 },
    { day: "Day 5", aqi: 44 }
  ]
};
