
export const analyticsData = {
  isDemo: true,
  location: "Kolkata, India",
  aqiStandard: "India CPCB",
  source: "Synthetic demonstration dataset"
};

export const dateRanges = [
  { id: "24h", label: "24 Hours", hours: 24 },
  { id: "7d", label: "7 Days", hours: 168 },
  { id: "30d", label: "30 Days", hours: 720 }
];

export const pollutantConfig = [
  {
    id: "pm25",
    name: "PM2.5",
    unit: "µg/m³",
    color: "#0D858C"
  },
  {
    id: "pm10",
    name: "PM10",
    unit: "µg/m³",
    color: "#65B741"
  },
  {
    id: "no2",
    name: "NO₂",
    unit: "µg/m³",
    color: "#E8C547"
  },
  {
    id: "so2",
    name: "SO₂",
    unit: "µg/m³",
    color: "#F39C42"
  },
  {
    id: "co",
    name: "CO",
    unit: "mg/m³",
    color: "#E65B50"
  },
  {
    id: "o3",
    name: "O₃",
    unit: "µg/m³",
    color: "#6478C4"
  }
];

function round(value, decimals = 1) {
  return Number(value.toFixed(decimals));
}

function generateHistoricalData() {
  const records = [];

  const end = new Date();
  end.setHours(0, 0, 0, 0);

  for (let i = 719; i >= 0; i--) {
    const date = new Date(
      end.getTime() - (i + 1) * 60 * 60 * 1000
    );

    const hour = date.getHours();

    const morningPeak =
      38 * Math.exp(-Math.pow((hour - 9) / 2.5, 2));

    const eveningPeak =
      48 * Math.exp(-Math.pow((hour - 19) / 3, 2));

    const variation =
      18 * Math.sin(i * 0.17) +
      12 * Math.cos(i * 0.09);

    const aqi = Math.max(
      20,
      Math.min(
        500,
        Math.round(
          65 + morningPeak + eveningPeak + variation
        )
      )
    );

    records.push({
      id: date.toISOString(),
      timestamp: date.toISOString(),

      aqi,

      pm25: round(aqi * 0.48),
      pm10: round(aqi * 0.91),
      no2: round(12 + aqi * 0.24),
      so2: round(5 + aqi * 0.09),
      co: round(0.2 + aqi * 0.007, 2),
      o3: round(
        20 + 25 * Math.max(
          0,
          Math.sin((hour - 6) * Math.PI / 12)
        )
      ),

      isDemo: true
    });
  }

  return records;
}

export const historicalData = generateHistoricalData();
