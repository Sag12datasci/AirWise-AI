
export const indoorData = {
  isDemo: true,
  location: "Kolkata, India",

  overview: {
    aqi: 42,
    standard: "India CPCB",
    status: "Good",
    selectedRoom: "Living Room"
  },

  metrics: [
    {
      id: "pm25",
      name: "PM2.5",
      value: 12,
      unit: "µg/m³",
      icon: "wind"
    },
    {
      id: "pm10",
      name: "PM10",
      value: 24,
      unit: "µg/m³",
      icon: "cloud"
    },
    {
      id: "co2",
      name: "CO₂",
      value: 680,
      unit: "ppm",
      icon: "leaf"
    },
    {
      id: "voc",
      name: "TVOC",
      value: 180,
      unit: "ppb",
      icon: "flask"
    },
    {
      id: "temperature",
      name: "Temperature",
      value: 26,
      unit: "°C",
      icon: "thermometer"
    },
    {
      id: "humidity",
      name: "Humidity",
      value: 55,
      unit: "%",
      icon: "droplets"
    }
  ],

  rooms: [
    {
      id: "living",
      name: "Living Room",
      icon: "sofa",
      aqi: 42,
      pm25: 12,
      co2: 680
    },
    {
      id: "bedroom",
      name: "Bedroom",
      icon: "bed",
      aqi: 35,
      pm25: 9,
      co2: 820
    },
    {
      id: "kitchen",
      name: "Kitchen",
      icon: "cooking-pot",
      aqi: 112,
      pm25: 65,
      co2: 950
    },
    {
      id: "study",
      name: "Study Room",
      icon: "book-open",
      aqi: 48,
      pm25: 14,
      co2: 740
    }
  ],

  hourlyTrend: [
    { time: "06:00", aqi: 35 },
    { time: "08:00", aqi: 48 },
    { time: "10:00", aqi: 62 },
    { time: "12:00", aqi: 55 },
    { time: "14:00", aqi: 42 },
    { time: "16:00", aqi: 38 },
    { time: "18:00", aqi: 65 },
    { time: "20:00", aqi: 72 },
    { time: "22:00", aqi: 45 }
  ]
};

export const indoorChecklist = [
  {
    id: "ventilation",
    title: "Check outdoor AQI before opening windows",
    description: "Ventilate when outdoor conditions are favourable."
  },
  {
    id: "dust",
    title: "Clean dusty surfaces",
    description: "Use a damp cloth to reduce airborne dust."
  },
  {
    id: "kitchen",
    title: "Use kitchen exhaust ventilation",
    description: "Reduce cooking-related indoor pollution."
  },
  {
    id: "smoke",
    title: "Avoid indoor smoke",
    description: "Limit incense, candles and other smoke sources."
  },
  {
    id: "filter",
    title: "Inspect air purifier filters",
    description: "Follow the manufacturer's maintenance schedule."
  },
  {
    id: "humidity",
    title: "Monitor indoor humidity",
    description: "Avoid excessive moisture and mould growth."
  }
];
