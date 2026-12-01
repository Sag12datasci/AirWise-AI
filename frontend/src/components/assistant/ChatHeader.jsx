import { Bot, Plus, History } from "lucide-react";

export default function ChatHeader({
  city = "Kolkata",
  aiStatus = null,
  onNewChat,
  onToggleHistory,
  historyOpen,
  historyToggleRef
}) {
  let modeLabel = "Connecting...";
  let modeTone = "neutral";

  if (aiStatus?.offline) {
    modeLabel = "Backend offline";
    modeTone = "warning";
  } else if (aiStatus?.aiMode === "generative") {
    modeLabel = aiStatus.model
      ? `Gemini AI · ${aiStatus.model}`
      : "Gemini AI";
    modeTone = "generative";
  } else if (aiStatus?.aiMode === "fallback") {
    modeLabel = "Rule-Based Fallback";
    modeTone = "fallback";
  }

  return (
    <header className="assistant-header">
      <div className="assistant-logo" aria-hidden="true">
        <Bot size={26} />
      </div>

      <div className="assistant-brand-text">
        <h1 className="assistant-heading">AirWise AI</h1>
      </div>

      <div className="assistant-header-actions">
        <button
          ref={historyToggleRef}
          type="button"
          className="history-toggle-button"
          onClick={onToggleHistory}
          aria-label="Toggle chat history"
          aria-expanded={historyOpen}
          title="Chat History"
        >
          <History size={21} />
        </button>

        <button
          className="new-chat-button"
          onClick={onNewChat}
          type="button"
          aria-label="New chat"
          title="New Chat"
        >
          <Plus size={18} />
          <span>New Chat</span>
        </button>
      </div>

      <p className="assistant-subtitle">
        <span className="assistant-subtitle-city">{city}</span>
        <span aria-hidden="true">·</span>
        <span
          className={`assistant-status-pill ${modeTone}`}
          title={modeLabel}
          aria-label={`AI mode: ${modeLabel}`}
        >
          {modeLabel}
        </span>
      </p>
    </header>
  );
}
