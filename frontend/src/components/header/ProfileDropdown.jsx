
import {
  useState,
  useEffect,
  useRef
} from "react";

import { Link } from "react-router-dom";

import {
  UserRound,
  UserRoundPen,
  Settings,
  Bell,
  ShieldCheck,
  ChevronRight,
  Leaf,
  X
} from "lucide-react";

import useSettings from "../../hooks/useSettings";

import "../../styles/profile.css";

const profileMenu = [
  {
    id: "profile",
    title: "Edit Profile",
    description: "Manage your personal information",
    icon: UserRoundPen,
    path: "/settings#profile"
  },
  {
    id: "preferences",
    title: "Preferences",
    description: "Customize your experience",
    icon: Settings,
    path: "/settings#appearance"
  },
  {
    id: "notifications",
    title: "Notification Settings",
    description: "Manage your air quality alerts",
    icon: Bell,
    path: "/settings#notifications"
  },
  {
    id: "privacy",
    title: "Data & Privacy",
    description: "Manage your stored information",
    icon: ShieldCheck,
    path: "/settings#privacy"
  }
];

function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word[0].toUpperCase())
    .join("");
}

export default function ProfileDropdown() {
  const { settings } = useSettings();

  const [open, setOpen] = useState(false);

  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  const profile = settings.profile;

  const name = profile.name.trim();

  const displayName = name || "AirWise User";

  const email = profile.email.trim();

  const initials = getInitials(name);

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [open]);

  function closeDropdown() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div
      className="profile-dropdown-container"
      ref={containerRef}
    >

      <button
        ref={triggerRef}
        type="button"
        className="profile-trigger"
        aria-label={`Profile: ${displayName}`}
        aria-expanded={open}
        aria-controls="profile-dropdown"
        onClick={() =>
          setOpen(previous => !previous)
        }
      >

        {initials ? (
          <span>{initials}</span>
        ) : (
          <UserRound size={21} />
        )}

      </button>

      {open && (
        <section
          id="profile-dropdown"
          className="profile-dropdown"
          aria-label="Profile menu"
        >

          <div className="profile-dropdown-header">

            <div className="profile-large-avatar">

              {initials ? (
                <span>{initials}</span>
              ) : (
                <UserRound size={30} />
              )}

            </div>

            <div className="profile-user-information">

              <h3>{displayName}</h3>

              <p>
                {email || "Personal workspace"}
              </p>

              <span className="profile-local-label">
                Local profile
              </span>

            </div>

            <button
              type="button"
              className="profile-close-button"
              aria-label="Close profile menu"
              onClick={closeDropdown}
            >
              <X size={18} />
            </button>

          </div>

          <div className="profile-menu-list">

            {profileMenu.map(item => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.id}
                  to={item.path}
                  className="profile-menu-item"
                  onClick={() => setOpen(false)}
                >

                  <div className="profile-menu-icon">
                    <Icon size={20} />
                  </div>

                  <div className="profile-menu-text">

                    <strong>{item.title}</strong>

                    <span>{item.description}</span>

                  </div>

                  <ChevronRight
                    size={17}
                    className="profile-menu-arrow"
                  />

                </Link>
              );
            })}

          </div>

          <div className="profile-dropdown-footer">

            <div className="profile-brand-icon">
              <Leaf size={21} />
            </div>

            <div>
              <strong>AirWise AI</strong>

              <p>
                Atmospheric Intelligence
              </p>

              <small>Version 1.0.0</small>
            </div>

          </div>

        </section>
      )}

    </div>
  );
}
