import { useState, useEffect, useCallback, useRef } from "react";

import {
  fetchCurrentAqi,
  fetchAqiForecast,
  fetchCurrentWeather,
  fetchAqiMap,
  fetchLocations,
  fetchAssistantInsight
} from "../services/apiClient";

/**
 * Shared race-condition-safe async resource hook.
 * Aborts older in-flight requests and ignores out-of-order completions on rapid city switches.
 */
function useCityResource(city, fetcher) {
  const [reloadTick, setReloadTick] = useState(0);
  const activeKey = `${city}::${reloadTick}`;

  const [state, setState] = useState({
    key: null,
    data: null,
    error: null
  });

  const requestSeqRef = useRef(0);

  const retry = useCallback(() => {
    setReloadTick(tick => tick + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestSeqRef.current;

    fetcher(city, controller.signal)
      .then(result => {
        if (requestId !== requestSeqRef.current) return;
        setState({
          key: activeKey,
          data: result,
          error: null
        });
      })
      .catch(err => {
        if (requestId !== requestSeqRef.current) return;
        if (controller.signal.aborted) return;
        setState({
          key: activeKey,
          data: null,
          error: err?.message || "Failed to load environmental data."
        });
      });

    return () => {
      controller.abort();
    };
  }, [city, fetcher, activeKey]);

  const isCurrent = state.key === activeKey;

  return {
    data: isCurrent ? state.data : null,
    loading: !isCurrent,
    error: isCurrent ? state.error : null,
    retry
  };
}

export function useDashboardEnvironment(city) {
  const [reloadTick, setReloadTick] = useState(0);
  const activeKey = `${city}::${reloadTick}`;

  const [state, setState] = useState({
    key: null,
    aqi: null,
    forecast: null,
    weather: null,
    aqiError: null,
    forecastError: null,
    weatherError: null
  });

  const requestSeqRef = useRef(0);

  const retry = useCallback(() => {
    setReloadTick(tick => tick + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestSeqRef.current;

    Promise.allSettled([
      fetchCurrentAqi(city, { signal: controller.signal }),
      fetchAqiForecast(city, 24, { signal: controller.signal }),
      fetchCurrentWeather(city, { signal: controller.signal })
    ]).then(([aqiRes, forecastRes, weatherRes]) => {
      if (requestId !== requestSeqRef.current || controller.signal.aborted) {
        return;
      }

      setState({
        key: activeKey,
        aqi: aqiRes.status === "fulfilled" ? aqiRes.value : null,
        forecast: forecastRes.status === "fulfilled" ? forecastRes.value : null,
        weather: weatherRes.status === "fulfilled" ? weatherRes.value : null,
        aqiError:
          aqiRes.status === "rejected"
            ? aqiRes.reason?.message || "Unable to load current AQI."
            : null,
        forecastError:
          forecastRes.status === "rejected"
            ? forecastRes.reason?.message || "Unable to load AQI forecast."
            : null,
        weatherError:
          weatherRes.status === "rejected"
            ? weatherRes.reason?.message || "Unable to load current weather."
            : null
      });
    });

    return () => {
      controller.abort();
    };
  }, [city, activeKey]);

  const isCurrent = state.key === activeKey;

  return {
    aqi: isCurrent ? state.aqi : null,
    forecast: isCurrent ? state.forecast : null,
    weather: isCurrent ? state.weather : null,
    loading: !isCurrent,
    aqiError: isCurrent ? state.aqiError : null,
    forecastError: isCurrent ? state.forecastError : null,
    weatherError: isCurrent ? state.weatherError : null,
    retry
  };
}

const forecastFetcher = (city, signal) =>
  fetchAqiForecast(city, 24, { signal });

export function useForecastEnvironment(city) {
  return useCityResource(city, forecastFetcher);
}

const currentAqiFetcher = (city, signal) =>
  fetchCurrentAqi(city, { signal });

export function useOutdoorAqi(city) {
  return useCityResource(city, currentAqiFetcher);
}

const mapFetcher = (city, signal) =>
  fetchAqiMap(city, { signal });

export function useAqiMapEnvironment(city) {
  return useCityResource(city, mapFetcher);
}

export function useSupportedLocations(fallbackCities) {
  const [locations, setLocations] = useState(fallbackCities);
  const [source, setSource] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchLocations({ signal: controller.signal })
      .then(payload => {
        if (controller.signal.aborted) return;
        if (Array.isArray(payload?.locations) && payload.locations.length > 0) {
          setLocations(payload.locations);
          setSource(payload?.metadata?.source || null);
        }
      })
      .catch(() => {
        // Keep static catalog fallback cleanly when backend is offline.
      });

    return () => controller.abort();
  }, []);

  return { locations, source };
}

export function useDashboardInsight(city) {
  const [refreshTick, setRefreshTick] = useState(0);
  const activeKey = `${city}::${refreshTick}`;

  const [state, setState] = useState({
    key: null,
    data: null,
    error: null
  });

  const requestSeqRef = useRef(0);
  const manualRefreshRef = useRef(false);

  const refresh = useCallback(() => {
    manualRefreshRef.current = true;
    setRefreshTick(tick => tick + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestSeqRef.current;
    const isManualRefresh = manualRefreshRef.current;
    manualRefreshRef.current = false;

    fetchAssistantInsight(city, {
      refresh: isManualRefresh,
      signal: controller.signal
    })
      .then(result => {
        if (requestId !== requestSeqRef.current || controller.signal.aborted) {
          return;
        }
        setState({
          key: activeKey,
          data: result,
          error: null
        });
      })
      .catch(err => {
        if (requestId !== requestSeqRef.current || controller.signal.aborted) {
          return;
        }
        setState(prev => ({
          key: activeKey,
          data: prev.key?.startsWith(`${city}::`) ? prev.data : null,
          error: err?.message || "Unable to fetch AI insight."
        }));
      });

    return () => {
      controller.abort();
    };
  }, [city, activeKey]);

  const isCurrent = state.key === activeKey;

  return {
    insight: isCurrent ? state.data : null,
    loading: !isCurrent,
    error: isCurrent ? state.error : null,
    refresh
  };
}
