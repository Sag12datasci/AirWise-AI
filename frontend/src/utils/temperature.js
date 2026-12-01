export const ALLOWED_TEMPERATURE_UNITS = ["celsius", "fahrenheit"];

export function normalizeTemperatureUnit(unit) {
  return unit === "fahrenheit" ? "fahrenheit" : "celsius";
}

export function celsiusToFahrenheit(celsius) {
  if (typeof celsius !== "number" || !Number.isFinite(celsius)) {
    return null;
  }
  return (celsius * 9) / 5 + 32;
}

/**
 * Convert a backend-normalized Celsius value to the requested display unit.
 * Never mutates source data or double-converts.
 */
export function convertTemperature(tempCelsius, unit = "celsius", decimals = 1) {
  if (typeof tempCelsius !== "number" || !Number.isFinite(tempCelsius)) {
    return null;
  }
  const normalizedUnit = normalizeTemperatureUnit(unit);
  const raw =
    normalizedUnit === "fahrenheit"
      ? celsiusToFahrenheit(tempCelsius)
      : tempCelsius;

  if (raw === null) return null;
  const factor = 10 ** decimals;
  return Math.round(raw * factor) / factor;
}

export function getTemperatureUnitSymbol(unit = "celsius") {
  return normalizeTemperatureUnit(unit) === "fahrenheit" ? "°F" : "°C";
}

export function formatTemperature(tempCelsius, unit = "celsius", { decimals = 1 } = {}) {
  const converted = convertTemperature(tempCelsius, unit, decimals);
  if (converted === null) {
    return "Unavailable";
  }
  return `${converted}${getTemperatureUnitSymbol(unit)}`;
}
