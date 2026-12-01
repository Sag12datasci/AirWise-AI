
export const plannerData = {
  isDemo: true,
  location: "Kolkata, India",
  aqiStandard: "India CPCB",

  hourlyForecast: [
    { time: "06:00", aqi: 82 },
    { time: "07:00", aqi: 95 },
    { time: "08:00", aqi: 112 },
    { time: "09:00", aqi: 128 },
    { time: "10:00", aqi: 105 },
    { time: "11:00", aqi: 78 },
    { time: "12:00", aqi: 62 },
    { time: "13:00", aqi: 45 },
    { time: "14:00", aqi: 38 },
    { time: "15:00", aqi: 42 },
    { time: "16:00", aqi: 55 },
    { time: "17:00", aqi: 76 },
    { time: "18:00", aqi: 115 },
    { time: "19:00", aqi: 142 },
    { time: "20:00", aqi: 126 },
    { time: "21:00", aqi: 98 },
    { time: "22:00", aqi: 85 }
  ]
};

export const activityTypes = [
  { id: "walking", label: "Walking", outdoor: true },
  { id: "running", label: "Running", outdoor: true },
  { id: "cycling", label: "Cycling", outdoor: true },
  { id: "commuting", label: "Commuting", outdoor: true },
  { id: "shopping", label: "Shopping", outdoor: true },
  { id: "exercise", label: "Indoor Exercise", outdoor: false },
  { id: "studying", label: "Studying", outdoor: false },
  { id: "working", label: "Working Indoors", outdoor: false },
  { id: "other", label: "Other Activity", outdoor: null }
];
