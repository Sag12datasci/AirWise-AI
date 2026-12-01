
import { NavLink } from "react-router-dom";
import { Wind } from "lucide-react";
import { navigation } from "../utils/navigation";
import "../styles/sidebar.css";

export default function Sidebar() {
  return (
    <aside className="sidebar">

      <div className="sidebar-brand">
        <div className="brand-icon">
          <Wind size={26} />
        </div>

        <div>
          <h2>AirWise AI</h2>
          <p>Atmospheric Intelligence</p>
        </div>
      </div>

      <nav className="sidebar-navigation">
        {navigation.map(({ name, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >
            <Icon size={21} />
            <span>{name}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <span className="status-dot"></span>
        AirWise AI
      </div>

    </aside>
  );
}
