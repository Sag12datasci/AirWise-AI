import AQIHero from "../components/dashboard/AQIHero";
import WeatherMetrics from "../components/dashboard/WeatherMetrics";
import PollutantCards from "../components/dashboard/PollutantCards";
import AQITrend from "../components/dashboard/AQITrend";
import AQIForecast from "../components/dashboard/AQIForecast";
import HealthAdvisory from "../components/dashboard/HealthAdvisory";
import AIInsight from "../components/dashboard/AIInsight";
import LifestyleRecommendations from "../components/dashboard/LifestyleRecommendations";
import EnvironmentStatusBanner from "../components/common/EnvironmentStatusBanner";

import useSettings from "../hooks/useSettings";
import { useDashboardEnvironment } from "../hooks/useEnvironmentData";
import { getSourceBadgeInfo } from "../utils/aqi";

import "../styles/dashboard.css";

export default function Dashboard() {
  const { settings } = useSettings();
  const { city, country } = settings.location;

  const {
    aqi,
    forecast,
    weather,
    loading,
    aqiError,
    forecastError,
    weatherError,
    retry
  } = useDashboardEnvironment(city);

  const locationLabel = `${aqi?.city || city}, ${aqi?.country || country}`;

  const heroData = aqi
    ? {
        aqi: aqi.aqi,
        status: aqi.status,
        dominantPollutant: aqi.dominant_pollutant,
        description: aqi.description,
        color: aqi.color,
        observed_at: aqi.observed_at
      }
    : null;

  const weatherData = weather
    ? {
        temperature: weather.temperature_c,
        humidity: weather.humidity_percent,
        windSpeed: weather.wind_speed_kmh,
        uvIndex: weather.uv_index,
        condition: weather.condition
      }
    : null;

  const primaryError = aqiError || forecastError || weatherError;
  const badge = loading ? null : getSourceBadgeInfo(aqi?.metadata);

  return (
    <section className="dashboard">
      <div>
        <h1 className="page-heading">
          Air Quality Dashboard
        </h1>

        <p className="page-description">
          Understand your air. Improve your everyday life.
          {badge && ` — ${badge.label}`}
        </p>
      </div>

      <EnvironmentStatusBanner
        loading={loading}
        error={primaryError}
        metadata={aqi?.metadata || weather?.metadata}
        onRetry={retry}
        loadingText={`Loading live environmental data for ${city}...`}
      />

      <AQIHero
        data={heroData}
        metadata={aqi?.metadata}
        location={locationLabel}
        loading={loading}
        error={aqiError}
        onRetry={retry}
      />

      <WeatherMetrics
        data={weatherData}
        metadata={weather?.metadata}
        loading={loading}
      />

      <HealthAdvisory
        data={heroData}
        metadata={aqi?.metadata}
      />

      <PollutantCards
        data={aqi?.pollutants || []}
        metadata={aqi?.metadata}
        loading={loading}
      />

      <div className="dashboard-charts">
        <AQITrend
          data={forecast?.hourly || []}
          metadata={forecast?.metadata}
          loading={loading}
        />
        <AQIForecast
          data={forecast?.daily || []}
          metadata={forecast?.metadata}
          loading={loading}
        />
      </div>

      <AIInsight
        city={city}
        data={heroData}
        metadata={aqi?.metadata}
      />

      <LifestyleRecommendations />
    </section>
  );
}
