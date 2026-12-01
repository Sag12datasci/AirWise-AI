from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

from app.providers.http_client import ProviderResponseError, ResilientHttpClient
from app.utils.aqi import (
    CPCBCalculationResult,
    calculate_cpcb_aqi,
    convert_pollutant_to_cpcb_unit,
)

CPCB_ATTRIBUTION = "Official monitoring station readings sourced from CPCB via data.gov.in."

CPCB_POLLUTANT_ALIASES: dict[str, str] = {
    "PM2.5": "PM2.5",
    "PM10": "PM10",
    "NO2": "NO2",
    "SO2": "SO2",
    "CO": "CO",
    "OZONE": "O3",
    "O3": "O3",
}


@dataclass(frozen=True)
class CPCBStationReading:
    station_id: str
    station_name: str
    city: str
    state: str | None
    latitude: float
    longitude: float
    observed_at: datetime | None
    concentrations_cpcb: dict[str, float | None]
    aqi_result: CPCBCalculationResult
    source: str = "CPCB / data.gov.in"


def _parse_cpcb_timestamp(raw: Any) -> datetime | None:
    if not isinstance(raw, str) or not raw.strip():
        return None
    ist = timezone(timedelta(hours=5, minutes=30))
    for fmt in ("%d-%m-%Y %H:%M:%S", "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S"):
        try:
            dt = datetime.strptime(raw.strip(), fmt).replace(tzinfo=ist)
            return dt.astimezone(UTC)
        except ValueError:
            continue
    return None


def _parse_float(raw: Any) -> float | None:
    if raw is None or raw == "NA" or raw == "":
        return None
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return None
    return val if math.isfinite(val) and val >= 0 else None


class CPCBDataGovProvider:
    """Optional CPCB monitoring station client backed by data.gov.in (requires server API key)."""

    SOURCE_NAME = "CPCB / data.gov.in"

    def __init__(
        self,
        http_client: ResilientHttpClient,
        base_url: str,
        api_key: str | None = None,
    ) -> None:
        self.http_client = http_client
        self.base_url = base_url
        self.api_key = api_key

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key and self.api_key.strip())

    async def fetch_city_stations(self, city_name: str) -> list[CPCBStationReading]:
        if not self.is_configured:
            return []

        payload = await self.http_client.get_json(
            self.base_url,
            params={
                "api-key": self.api_key,
                "format": "json",
                "limit": 200,
                "filters[city]": city_name,
            },
        )
        if not isinstance(payload, dict):
            raise ProviderResponseError("Unexpected CPCB data.gov.in response structure.")

        records = payload.get("records")
        if not isinstance(records, list):
            return []

        return self.parse_station_records(records, city_name=city_name)

    def parse_station_records(
        self,
        records: list[dict[str, Any]],
        city_name: str,
    ) -> list[CPCBStationReading]:
        grouped: dict[str, dict[str, Any]] = {}

        for record in records[:500]:
            if not isinstance(record, dict):
                continue
            station_name = str(record.get("station") or "").strip()[:120]
            lat = _parse_float(record.get("latitude"))
            lon = _parse_float(record.get("longitude"))
            if (
                not station_name
                or lat is None
                or lon is None
                or not (-90.0 <= lat <= 90.0)
                or not (-180.0 <= lon <= 180.0)
            ):
                continue

            pollutant_raw = str(record.get("pollutant_id") or "").strip().upper()
            pollutant_key = CPCB_POLLUTANT_ALIASES.get(pollutant_raw)
            if not pollutant_key:
                continue

            # CPCB data.gov.in reports pollutant_avg in CPCB units (CO in mg/m³, others in µg/m³)
            avg_val = _parse_float(record.get("pollutant_avg"))
            if avg_val is None:
                continue

            converted = convert_pollutant_to_cpcb_unit(pollutant_key, avg_val)
            if converted is None:
                continue

            bucket = grouped.setdefault(
                station_name,
                {
                    "station_name": station_name,
                    "city": str(record.get("city") or city_name),
                    "state": record.get("state"),
                    "latitude": lat,
                    "longitude": lon,
                    "observed_at": _parse_cpcb_timestamp(record.get("last_update")),
                    "concentrations": {},
                },
            )
            bucket["concentrations"][pollutant_key] = converted
            ts = _parse_cpcb_timestamp(record.get("last_update"))
            if ts and (bucket["observed_at"] is None or ts > bucket["observed_at"]):
                bucket["observed_at"] = ts

        stations: list[CPCBStationReading] = []
        for idx, bucket in enumerate(grouped.values(), start=1):
            concentrations = bucket["concentrations"]
            aqi_result = calculate_cpcb_aqi(concentrations)
            stations.append(
                CPCBStationReading(
                    station_id=f"cpcb-{idx}-{bucket['station_name'].lower().replace(' ', '-')[:24]}",
                    station_name=bucket["station_name"],
                    city=bucket["city"],
                    state=bucket["state"],
                    latitude=bucket["latitude"],
                    longitude=bucket["longitude"],
                    observed_at=bucket["observed_at"],
                    concentrations_cpcb=concentrations,
                    aqi_result=aqi_result,
                    source=self.SOURCE_NAME,
                )
            )
        return stations
