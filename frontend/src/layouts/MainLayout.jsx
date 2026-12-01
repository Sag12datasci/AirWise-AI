import { Suspense, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import MobileNav from "../components/MobileNav";
import PageLoader from "../components/PageLoader";
import ErrorBoundary from "../components/ErrorBoundary";
import "../styles/layout.css";

const ROUTE_TITLES = {
  "/": "Dashboard | AirWise AI",
  "/map": "Live AQI Map | AirWise AI",
  "/assistant": "AI Assistant | AirWise AI",
  "/planner": "Daily Planner | AirWise AI",
  "/indoor": "Indoor Air Quality | AirWise AI",
  "/eco": "Eco Impact | AirWise AI",
  "/analytics": "Analytics | AirWise AI",
  "/settings": "Settings | AirWise AI"
};

export default function MainLayout() {
  const location = useLocation();

  useEffect(() => {
    document.title = ROUTE_TITLES[location.pathname] || "AirWise AI | Atmospheric Intelligence";
  }, [location.pathname]);

  return (
    <div className="app-layout">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Sidebar />

      <div className="main-container">
        <Header />

        <main id="main-content" className="page-content" tabIndex={-1}>
          <ErrorBoundary variant="route" key={location.pathname}>
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      <MobileNav />
    </div>
  );
}
