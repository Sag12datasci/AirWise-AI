import { Component } from "react";
import { AlertTriangle, RefreshCw, RotateCcw } from "lucide-react";

function isChunkLoadFailure(error) {
  const name = String(error?.name || "");
  const message = String(error?.message || "");
  return (
    name === "ChunkLoadError" ||
    /dynamically imported module|loading chunk|failed to fetch/i.test(message)
  );
}

/**
 * React Error Boundary providing friendly, sanitized recovery for page/chunk and app failures.
 * Never exposes stack traces or triggers automatic reload loops.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      isChunkError: false
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkError: isChunkLoadFailure(error)
    };
  }

  handleRetry = () => {
    this.setState({ hasError: false, isChunkError: false });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isRoute = this.props.variant === "route";
    const title = this.state.isChunkError
      ? "Unable to load this page module"
      : isRoute
      ? "This section encountered an unexpected issue"
      : "AirWise AI encountered an unexpected issue";

    const description = this.state.isChunkError
      ? "Check your network connection or reload to fetch the latest page resources. Other sections remain available."
      : "Your locally saved settings, chats, and eco records remain safe. Try recovering this view or reloading the page.";

    return (
      <section className="error-boundary-card" role="alert" aria-live="assertive">
        <div className="error-boundary-icon">
          <AlertTriangle size={26} />
        </div>

        <h2>{title}</h2>
        <p>{description}</p>

        <div className="error-boundary-actions">
          <button
            type="button"
            className="error-boundary-button primary"
            onClick={this.handleRetry}
          >
            <RotateCcw size={16} />
            Try Again
          </button>

          <button
            type="button"
            className="error-boundary-button secondary"
            onClick={this.handleReload}
          >
            <RefreshCw size={16} />
            Reload Page
          </button>
        </div>
      </section>
    );
  }
}
