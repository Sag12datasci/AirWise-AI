import { useState } from "react";
import { Send, Square } from "lucide-react";

export default function ChatInput({ onSend, onCancel, isTyping }) {
  const [message, setMessage] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    if (!message.trim() || isTyping) return;

    onSend(message.trim());
    setMessage("");
  }

  return (
    <div className="chat-input-section">
      <form
        className="chat-input-form"
        onSubmit={handleSubmit}
      >
        <textarea
          id="assistant-message-input"
          name="message"
          value={message}
          onChange={event => setMessage(event.target.value)}
          placeholder="Ask about AQI, timing, indoor air or eco impact..."
          aria-label="Your message"
          rows={1}
          maxLength={1000}
          onKeyDown={event => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              handleSubmit(event);
            }
          }}
        />

        {isTyping ? (
          <button
            type="button"
            className="chat-cancel-button"
            aria-label="Cancel response generation"
            title="Stop generating"
            onClick={onCancel}
          >
            <Square size={18} />
          </button>
        ) : (
          <button
            type="submit"
            className="chat-send-button"
            aria-label="Send message"
            disabled={!message.trim()}
          >
            <Send size={21} />
          </button>
        )}
      </form>

      <p className="chat-disclaimer">
        Grounded in backend environmental data · Informational guidance, not medical advice
      </p>
    </div>
  );
}
