import { AlertTriangle, RefreshCw, Info, LoaderCircle } from "lucide-react";

export default function EnvironmentStatusBanner({
  loading = false,
  error = null,
  metadata = null,
  onRetry = null,
  loadingText = "Fetching latest environmental data..."
}) {
  if (loading) {
    return (
      <div className="env-status-banner env-status-loading" role="status" aria-live="polite">
        <LoaderCircle size={18} className="env-spinner" />
        <span>{loadingText}</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="env-status-banner env-status-error" role="alert">
        <div className="env-status-message">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>

        {onRetry && (
          <button
            type="button"
            className="env-retry-button"
            onClick={onRetry}
          >
            <RefreshCw size={15} />
            Retry
          </button>
        )}
      </div>
    );
  }

  if (metadata && (metadata.is_stale || metadata.is_demo || metadata.data_mode === "unavailable")) {
    return (
      <div className="env-status-banner env-status-warning" role="status">
        <div className="env-status-message">
          <Info size={18} />
          <span>{metadata.disclaimer}</span>
        </div>

        {onRetry && (
          <button
            type="button"
            className="env-retry-button"
            onClick={onRetry}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        )}
      </div>
    );
  }

  return null;
}
