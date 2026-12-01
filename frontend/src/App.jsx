import { lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import ErrorBoundary from "./components/ErrorBoundary";
import MainLayout from "./layouts/MainLayout";

function lazyWithRetry(importer) {
  return lazy(() =>
    importer().catch(firstError =>
      // Perform a single bounded re-attempt for transient network/chunk glitches
      new Promise((resolve, reject) => {
        setTimeout(() => {
          importer().then(resolve, () => reject(firstError));
        }, 250);
      })
    )
  );
}

const Dashboard = lazyWithRetry(() => import("./pages/Dashboard"));
const LiveMap = lazyWithRetry(() => import("./pages/LiveMap"));
const AIAssistant = lazyWithRetry(() => import("./pages/AIAssistant"));
const DailyPlanner = lazyWithRetry(() => import("./pages/DailyPlanner"));
const IndoorAir = lazyWithRetry(() => import("./pages/IndoorAir"));
const EcoImpact = lazyWithRetry(() => import("./pages/EcoImpact"));
const Analytics = lazyWithRetry(() => import("./pages/Analytics"));
const Settings = lazyWithRetry(() => import("./pages/Settings"));

export default function App() {
  return (
    <ErrorBoundary variant="app">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<MainLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="map" element={<LiveMap />} />
            <Route path="assistant" element={<AIAssistant />} />
            <Route path="planner" element={<DailyPlanner />} />
            <Route path="indoor" element={<IndoorAir />} />
            <Route path="eco" element={<EcoImpact />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
