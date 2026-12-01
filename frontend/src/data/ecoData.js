
export const ecoData = {
  isDemo: true,
  location: "Kolkata, India",
  emissionUnit: "kg CO₂e",
  defaultBaseline: "car"
};

// Illustrative emission factors.
// Unit: kg CO₂e per passenger-kilometre.
// Replace with verified regional factors later.

export const transportModes = [
  {
    id: "walking",
    name: "Walking",
    icon: "footprints",
    emissionFactor: 0,
    color: "#65B741"
  },
  {
    id: "cycling",
    name: "Cycling",
    icon: "bike",
    emissionFactor: 0,
    color: "#25B9B1"
  },
  {
    id: "metro",
    name: "Metro",
    icon: "train-front",
    emissionFactor: 0.035,
    color: "#0D858C"
  },
  {
    id: "bus",
    name: "Public Bus",
    icon: "bus",
    emissionFactor: 0.065,
    color: "#4A6B79"
  },
  {
    id: "electric-car",
    name: "Electric Car",
    icon: "battery-charging",
    emissionFactor: 0.09,
    color: "#7CBF9E"
  },
  {
    id: "motorcycle",
    name: "Motorcycle",
    icon: "bike",
    emissionFactor: 0.11,
    color: "#E8C547"
  },
  {
    id: "car",
    name: "Petrol Car",
    icon: "car-front",
    emissionFactor: 0.18,
    color: "#F39C42"
  }
];

export const sustainableAlternatives = [
  {
    id: "public-transport",
    title: "Choose Public Transport",
    description:
      "Replace individual car journeys with metro or bus travel where practical.",
    impact:
      "Shared transport can reduce emissions per passenger.",
    icon: "bus",
    category: "Transport"
  },
  {
    id: "active-travel",
    title: "Walk or Cycle",
    description:
      "Consider walking or cycling for short journeys when air quality and road conditions permit.",
    impact:
      "Reduces direct motor vehicle emissions.",
    icon: "bike",
    category: "Lifestyle"
  },
  {
    id: "energy",
    title: "Reduce Electricity Waste",
    description:
      "Switch off unused lights, fans and appliances.",
    impact:
      "Reduces unnecessary electricity demand.",
    icon: "lightbulb",
    category: "Energy"
  },
  {
    id: "reusable",
    title: "Choose Reusable Products",
    description:
      "Use reusable bags, bottles and containers.",
    impact:
      "Can reduce demand for disposable materials.",
    icon: "shopping-bag",
    category: "Waste"
  },
  {
    id: "burning",
    title: "Avoid Burning Waste",
    description:
      "Dispose of household waste through appropriate collection services.",
    impact:
      "Helps prevent smoke and particulate pollution.",
    icon: "flame",
    category: "Air Quality"
  },
  {
    id: "carpool",
    title: "Share Your Journey",
    description:
      "Consider carpooling when public transport is unavailable.",
    impact:
      "Can reduce emissions per passenger.",
    icon: "users",
    category: "Transport"
  }
];

export const ecoChallenges = [
  {
    id: "car-free-trip",
    title: "Complete a Car-Free Journey",
    description:
      "Replace one car trip with a practical alternative.",
    points: 30,
    icon: "bike"
  },
  {
    id: "save-energy",
    title: "Reduce Electricity Waste",
    description:
      "Switch off unnecessary electrical appliances.",
    points: 20,
    icon: "zap"
  },
  {
    id: "reusable-bottle",
    title: "Carry a Reusable Bottle",
    description:
      "Avoid purchasing a disposable plastic bottle.",
    points: 10,
    icon: "droplets"
  },
  {
    id: "public-transport",
    title: "Use Public Transport",
    description:
      "Complete a journey using a bus or metro.",
    points: 25,
    icon: "train-front"
  },
  {
    id: "segregate-waste",
    title: "Segregate Household Waste",
    description:
      "Separate recyclable and organic household waste.",
    points: 15,
    icon: "recycle"
  },
  {
    id: "eco-awareness",
    title: "Share Environmental Awareness",
    description:
      "Share a useful pollution prevention tip.",
    points: 10,
    icon: "leaf"
  }
];
