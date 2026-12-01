import { availableCities } from "../data/settingsData.js";

export const DEFAULT_CITY_COVERAGE_RADIUS_KM = 85;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return Infinity;
  }

  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

export function matchSupportedCityFromCoords(
  latitude,
  longitude,
  cities = availableCities,
  maxDistanceKm = DEFAULT_CITY_COVERAGE_RADIUS_KM
) {
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    !Array.isArray(cities) ||
    cities.length === 0
  ) {
    return {
      matched: false,
      city: null,
      nearestCity: null,
      distanceKm: null
    };
  }

  let nearest = null;
  let minDistance = Infinity;

  for (const city of cities) {
    if (
      typeof city?.latitude !== "number" ||
      typeof city?.longitude !== "number"
    ) {
      continue;
    }
    const distance = haversineDistanceKm(
      latitude,
      longitude,
      city.latitude,
      city.longitude
    );
    if (distance < minDistance) {
      minDistance = distance;
      nearest = city;
    }
  }

  if (!nearest || !Number.isFinite(minDistance)) {
    return {
      matched: false,
      city: null,
      nearestCity: null,
      distanceKm: null
    };
  }

  const roundedKm = Math.round(minDistance);
  if (minDistance <= maxDistanceKm) {
    return {
      matched: true,
      city: nearest,
      nearestCity: nearest,
      distanceKm: roundedKm
    };
  }

  return {
    matched: false,
    city: null,
    nearestCity: nearest,
    distanceKm: roundedKm
  };
}

/**
 * Explicitly request one-shot browser location ONLY on user click.
 * Coordinates are matched locally and immediately discarded (never stored or sent to AI).
 */
export function requestBrowserCity({
  geolocation = typeof navigator !== "undefined" ? navigator.geolocation : null,
  cities = availableCities,
  timeoutMs = 8000,
  maxDistanceKm = DEFAULT_CITY_COVERAGE_RADIUS_KM
} = {}) {
  if (!geolocation || typeof geolocation.getCurrentPosition !== "function") {
    return Promise.resolve({
      status: "unavailable",
      city: null,
      nearestCity: null,
      distanceKm: null,
      message: "Geolocation is not supported by this browser."
    });
  }

  return new Promise(resolve => {
    geolocation.getCurrentPosition(
      position => {
        const lat = position?.coords?.latitude;
        const lon = position?.coords?.longitude;
        const match = matchSupportedCityFromCoords(
          lat,
          lon,
          cities,
          maxDistanceKm
        );

        if (match.matched && match.city) {
          resolve({
            status: "matched",
            city: match.city,
            nearestCity: match.nearestCity,
            distanceKm: match.distanceKm,
            message: `Detected ${match.city.name} (${match.distanceKm} km from city center).`
          });
          return;
        }

        const nearestHint = match.nearestCity
          ? ` Nearest supported city: ${match.nearestCity.name} (${match.distanceKm} km away).`
          : "";
        resolve({
          status: "unsupported_region",
          city: null,
          nearestCity: match.nearestCity,
          distanceKm: match.distanceKm,
          message: `Your current location is outside AirWise AI's 8 supported Indian monitoring cities.${nearestHint} Your saved city selection was preserved.`
        });
      },
      error => {
        const code = error?.code;
        if (code === 1) {
          resolve({
            status: "permission_denied",
            city: null,
            nearestCity: null,
            distanceKm: null,
            message:
              "Location permission was denied. You can continue selecting a city manually."
          });
          return;
        }
        if (code === 3) {
          resolve({
            status: "timeout",
            city: null,
            nearestCity: null,
            distanceKm: null,
            message:
              "Location detection timed out. Please try again or choose a city manually."
          });
          return;
        }
        resolve({
          status: "unavailable",
          city: null,
          nearestCity: null,
          distanceKm: null,
          message:
            "Unable to determine your current location. Please select a city manually."
        });
      },
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 300000
      }
    );
  });
}
