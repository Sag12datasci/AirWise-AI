
import NotificationCenter from "./header/NotificationCenter";
import GlobalSearch from "./header/GlobalSearch";
import LocationSelector from "./header/LocationSelector";
import ProfileDropdown from "./header/ProfileDropdown";

import "../styles/header.css";

export default function Header() {
  return (
    <header className="app-header">

      <LocationSelector />

      <div className="header-actions">

        <GlobalSearch />

        <NotificationCenter />

        <ProfileDropdown />

      </div>

    </header>
  );
}
