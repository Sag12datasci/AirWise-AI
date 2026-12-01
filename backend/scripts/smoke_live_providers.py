"""Live connectivity smoke test against Open-Meteo providers (run manually)."""

import asyncio

from app.services.environment_service import EnvironmentService


async def main() -> None:
    service = EnvironmentService()
    locations = await service.get_locations()
    print(f"Locations: total={locations.total}, source={locations.metadata.source}")

    aqi = await service.get_current_aqi("Kolkata")
    print(
        f"AQI Kolkata: aqi={aqi.aqi}, status={aqi.status}, "
        f"mode={aqi.metadata.data_mode}, source={aqi.metadata.source}"
    )

    forecast = await service.get_aqi_forecast("Kolkata", hours=12)
    print(
        f"Forecast Kolkata: hourly={len(forecast.hourly)}, daily={len(forecast.daily)}, "
        f"mode={forecast.metadata.data_mode}"
    )

    weather = await service.get_current_weather("Kolkata")
    print(
        f"Weather Kolkata: temp={weather.temperature_c}C, "
        f"humidity={weather.humidity_percent}%, condition={weather.condition}"
    )

    aqi_map = await service.get_aqi_map("Kolkata")
    print(
        f"Map Kolkata: points={aqi_map.total}, mode={aqi_map.metadata.data_mode}, "
        f"type={aqi_map.metadata.data_type}"
    )


if __name__ == "__main__":
    asyncio.run(main())
