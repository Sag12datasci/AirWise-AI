
import { useState, useEffect, useRef, useCallback } from "react";
import { NavLink } from "react-router-dom";
import { Ellipsis, X } from "lucide-react";
import { navigation } from "../utils/navigation";
import "../styles/mobile-nav.css";

export default function MobileNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const menuRef = useRef(null);

  const primaryLinks = navigation.slice(0, 4);
  const secondaryLinks = navigation.slice(4);

  const closeMore = useCallback(() => {
    setMoreOpen(false);
    requestAnimationFrame(() => {
      moreButtonRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!moreOpen) return;

    closeButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMore();
        return;
      }

      if (event.key === "Tab" && menuRef.current) {
        const focusable = menuRef.current.querySelectorAll(
          'a[href], button:not([disabled])'
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [moreOpen, closeMore]);

  return (
    <>
      {moreOpen && (
        <div
          className="mobile-overlay"
          onClick={closeMore}
        >
          <div
            id="mobile-more-menu"
            ref={menuRef}
            className="mobile-more-menu"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-more-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="more-menu-header">
              <h3 id="mobile-more-title">Explore AirWise AI</h3>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeMore}
                aria-label="Close menu"
              >
                <X size={22} />
              </button>
            </div>

            {secondaryLinks.map(({ name, path, icon: Icon }) => (
              <NavLink
                key={path}
                to={path}
                className="more-menu-link"
                onClick={() => setMoreOpen(false)}
              >
                <Icon size={22} />
                <span>{name}</span>
              </NavLink>
            ))}
          </div>
        </div>
      )}

      <nav className="mobile-nav" aria-label="Mobile navigation">

        {primaryLinks.map(({ path, icon: Icon }, index) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            onClick={() => setMoreOpen(false)}
            className={({ isActive }) =>
              `mobile-nav-link ${isActive ? "active" : ""}
              ${index === 2 ? "ai-nav-link" : ""}`
            }
          >
            <Icon size={22} />
            <span>{["Home", "Map", "AI", "Planner"][index]}</span>
          </NavLink>
        ))}

        <button
          ref={moreButtonRef}
          type="button"
          className="mobile-nav-link"
          onClick={() => setMoreOpen(prev => !prev)}
          aria-expanded={moreOpen}
          aria-controls="mobile-more-menu"
        >
          <Ellipsis size={24} />
          <span>More</span>
        </button>

      </nav>
    </>
  );
}
