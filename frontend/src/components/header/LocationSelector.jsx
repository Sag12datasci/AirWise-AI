import { useState, useEffect, useRef } from "react";

import {
  MapPin,
  ChevronDown,
  Search,
  Check,
  LocateFixed,
  Info,
  LoaderCircle
} from "lucide-react";

import useSettings from "../../hooks/useSettings";
import { useSupportedLocations } from "../../hooks/useEnvironmentData";
import { availableCities } from "../../data/settingsData";
import { requestBrowserCity } from "../../utils/geolocation";

export default function LocationSelector() {
  const { settings, changeSetting } = useSettings();
  const { locations: cityOptions } = useSupportedLocations(availableCities);

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [geoFeedback, setGeoFeedback] = useState("");

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const searchRef = useRef(null);

  const location = settings.location;

  const filteredCities = cityOptions.filter(city =>
    `${city.name} ${city.country}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  useEffect(() => {
    if (!open) return;

    searchRef.current?.focus();

    function handleOutsideClick(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
        setSearch("");
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        setSearch("");
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  function handleSelect(city) {
    changeSetting("location", "city", city.name);
    changeSetting("location", "useCurrentLocation", false);
    setGeoFeedback("");
    setOpen(false);
    setSearch("");
    triggerRef.current?.focus();
  }

  async function handleDetectLocation() {
    if (detecting) return;
    setDetecting(true);
    setGeoFeedback("");

    const result = await requestBrowserCity({ cities: cityOptions });
    setDetecting(false);

    if (result.status === "matched" && result.city) {
      changeSetting("location", "city", result.city.name);
      changeSetting("location", "useCurrentLocation", true);
      setGeoFeedback(result.message);
    } else {
      changeSetting("location", "useCurrentLocation", false);
      setGeoFeedback(result.message);
    }
  }

  return (
    <div className="header-location-selector" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className="header-location-trigger"
        aria-expanded={open}
        aria-controls="header-location-dropdown"
        onClick={() => {
          setOpen(previous => !previous);
          setSearch("");
          setGeoFeedback("");
        }}
      >
        <div className="header-location-icon">
          <MapPin size={21} />
        </div>

        <div className="header-location-text">
          <span>Preferred location</span>

          <strong>
            {location.city}, {location.country}
          </strong>
        </div>

        <ChevronDown
          size={16}
          className={`header-location-chevron ${open ? "open" : ""}`}
        />
      </button>

      {open && (
        <section
          id="header-location-dropdown"
          className="header-location-dropdown"
          aria-label="Select location"
        >
          <div className="header-dropdown-heading">
            <h3>Select Location</h3>

            <p>Choose your preferred monitoring city.</p>
          </div>

          <div className="header-city-search">
            <Search size={18} />

            <input
              ref={searchRef}
              id="location-city-search"
              name="citySearch"
              type="search"
              aria-label="Search cities"
              placeholder="Search city..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <div className="header-city-list">
            {filteredCities.map(city => {
              const selected =
                city.name === location.city &&
                city.country === location.country;

              return (
                <button
                  type="button"
                  key={city.id}
                  aria-pressed={selected}
                  className={`header-city-option ${selected ? "active" : ""}`}
                  onClick={() => handleSelect(city)}
                >
                  <MapPin size={18} />

                  <span>
                    {city.name}, {city.country}
                  </span>

                  {selected && <Check size={18} />}
                </button>
              );
            })}

            {filteredCities.length === 0 && (
              <p className="header-city-empty">No matching cities found.</p>
            )}
          </div>

          <button
            type="button"
            className="header-geolocation-button"
            onClick={handleDetectLocation}
            disabled={detecting}
          >
            {detecting ? (
              <LoaderCircle size={18} className="env-spinner" />
            ) : (
              <LocateFixed size={18} />
            )}
            <span>
              {detecting ? "Detecting location..." : "Use current location"}
            </span>
          </button>

          {geoFeedback && (
            <p className="header-geo-feedback" role="status">
              {geoFeedback}
            </p>
          )}

          <div className="header-location-note">
            <Info size={16} />

            <p>
              City detection runs only when clicked. Precise coordinates are
              never stored or sent to Gemini AI.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
