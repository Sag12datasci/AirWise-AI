import { Wind } from "lucide-react";

export default function PageLoader() {
  return (
    <div
      className="page-loader"
      role="status"
      aria-live="polite"
    >
      <div className="page-loader-card">
        <div className="page-loader-icon" aria-hidden="true">
          <Wind size={24} />
        </div>
        <p className="page-loader-title">Loading view...</p>
        <span className="page-loader-subtitle">
          Preparing atmospheric data
        </span>
      </div>
    </div>
  );
}
