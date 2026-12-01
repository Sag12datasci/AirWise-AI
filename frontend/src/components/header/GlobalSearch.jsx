
import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback
} from "react";

import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";

import {
  Search,
  X,
  LayoutDashboard,
  Map,
  Bot,
  CalendarDays,
  House,
  Leaf,
  ChartNoAxesCombined,
  Settings,
  MapPin,
  Calculator,
  HeartPulse,
  Route,
  Download,
  Bell,
  ArrowUpRight,
  SearchX
} from "lucide-react";

import useSettings from "../../hooks/useSettings";

import {
  searchApplication
} from "../../data/searchData";

import "../../styles/search.css";

const icons = {
  dashboard: LayoutDashboard,
  map: Map,
  bot: Bot,
  calendar: CalendarDays,
  house: House,
  leaf: Leaf,
  chart: ChartNoAxesCombined,
  settings: Settings,
  pin: MapPin,
  calculator: Calculator,
  heart: HeartPulse,
  route: Route,
  download: Download,
  bell: Bell
};

export default function GlobalSearch() {
  const navigate = useNavigate();

  const { changeSetting, reducedMotion } = useSettings();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const previousFocusRef = useRef(null);
  const dialogRef = useRef(null);
  const resultRefs = useRef([]);

  const results = useMemo(
    () => searchApplication(query),
    [query]
  );

  const closeSearch = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  }, []);

  useEffect(() => {
    function handleShortcut(event) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();

        setOpen(previous => !previous);
        setQuery("");
        setActiveIndex(0);
      }
    }

    window.addEventListener(
      "keydown",
      handleShortcut
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleShortcut
      );
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const triggerFallback = triggerRef.current;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : triggerFallback;

    inputRef.current?.focus();

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow =
        previousOverflow;

      const returnTarget = previousFocusRef.current?.isConnected
        ? previousFocusRef.current
        : triggerFallback;
      returnTarget?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      resultRefs.current[activeIndex]
        ?.scrollIntoView({
          block: "nearest"
        });
    }
  }, [activeIndex, open, reducedMotion]);

  function handleSelect(item) {
    if (!item) return;

    if (item.type === "city") {
      changeSetting(
        "location",
        "city",
        item.city
      );

      changeSetting(
        "location",
        "country",
        item.country
      );

      navigate("/settings");

    } else if (item.type === "station") {

      navigate(
        `/map?station=${item.stationId}`
      );

    } else if (item.path) {

      navigate(item.path);

    }

    closeSearch();
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSearch();
      return;
    }

    if (event.key === "Tab") {
      const focusable = dialogRef.current
        ?.querySelectorAll(
          'button:not([disabled]), input'
        );

      if (!focusable?.length) return;

      const first = focusable[0];
      const last =
        focusable[focusable.length - 1];

      if (
        event.shiftKey &&
        document.activeElement === first
      ) {
        event.preventDefault();
        last.focus();

      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }

      return;
    }

    if (!results.length) return;

    const safeIndex = Math.min(activeIndex, results.length - 1);

    if (event.key === "ArrowDown") {
      event.preventDefault();

      const nextIndex = (safeIndex + 1) % results.length;
      setActiveIndex(nextIndex);
      if (event.target !== inputRef.current) {
        resultRefs.current[nextIndex]?.focus();
      }
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      const prevIndex = (safeIndex - 1 + results.length) % results.length;
      setActiveIndex(prevIndex);
      if (event.target !== inputRef.current) {
        resultRefs.current[prevIndex]?.focus();
      }
    }

    if (
      event.key === "Enter" &&
      event.target === inputRef.current
    ) {
      event.preventDefault();
      handleSelect(results[safeIndex]);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="global-search-trigger"
        aria-label="Search AirWise AI"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Search (Ctrl + K)"
        onClick={() => setOpen(true)}
      >
        <Search size={22} />
      </button>

      {open && createPortal(
        <div
          className="global-search-overlay"
          onClick={event => {
            if (
              event.target === event.currentTarget
            ) {
              closeSearch();
            }
          }}
        >
          <section
            ref={dialogRef}
            className="global-search-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Search AirWise AI"
            onKeyDown={handleKeyDown}
          >

            <div className="global-search-input-row">

              <Search size={23} />

              <input
                ref={inputRef}
                id="global-search-input"
                name="globalSearch"
                type="search"
                placeholder="Search AirWise AI..."
                aria-label="Search application"
                value={query}
                onChange={event => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
              />

              <button
                type="button"
                className="global-search-close"
                aria-label="Close search"
                onClick={closeSearch}
              >
                <X size={21} />
              </button>

            </div>

            <div className="global-search-content">

              <div className="global-search-heading">

                <span>
                  {query.trim()
                    ? "Search Results"
                    : "Quick Navigation"}
                </span>

                <small aria-live="polite">
                  {results.length} results
                </small>

              </div>

              <div className="global-search-results">

                {results.map((item, index) => {
                  const Icon =
                    icons[item.icon] || Search;

                  return (
                    <button
                      key={item.id}
                      ref={element => {
                        resultRefs.current[index] =
                          element;
                      }}
                      type="button"
                      className={
                        `global-search-result ${
                          index === activeIndex
                            ? "active"
                            : ""
                        }`
                      }
                      onMouseEnter={() =>
                        setActiveIndex(index)
                      }
                      onFocus={() =>
                        setActiveIndex(index)
                      }
                      onClick={() =>
                        handleSelect(item)
                      }
                    >

                      <div className="global-search-icon">
                        <Icon size={21} />
                      </div>

                      <div className="global-search-result-text">

                        <strong>{item.title}</strong>

                        <span>
                          {item.description}
                        </span>

                      </div>

                      <small className="global-search-category">
                        {item.category}
                      </small>

                      <ArrowUpRight
                        size={17}
                        className="global-search-arrow"
                      />

                    </button>
                  );
                })}

                {results.length === 0 && (
                  <div className="global-search-empty">

                    <SearchX size={42} />

                    <h3>No results found</h3>

                    <p>
                      Try searching for a page,
                      city or feature.
                    </p>

                  </div>
                )}

              </div>

            </div>

            <div className="global-search-footer">

              <div>
                <kbd>↑</kbd>
                <kbd>↓</kbd>
                <span>Navigate</span>
              </div>

              <div>
                <kbd>Enter</kbd>
                <span>Select</span>
              </div>

              <div>
                <kbd>Esc</kbd>
                <span>Close</span>
              </div>

            </div>

          </section>
        </div>,
        document.body
      )}
    </>
  );
}
