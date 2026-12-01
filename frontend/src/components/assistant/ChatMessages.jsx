import { useEffect, useRef } from "react";
import { Bot, UserRound, Sparkles, ShieldAlert, Clock } from "lucide-react";

import SafeMarkdown from "./SafeMarkdown";
import { formatObservedTime } from "../../utils/aqi";
import useSettings from "../../hooks/useSettings";

export default function ChatMessages({ messages, isTyping, city }) {
  const { settings } = useSettings();
  const bottomRef = useRef(null);

  useEffect(() => {
    const prefersReduced =
      settings.appearance.reducedMotion ||
      (typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    bottomRef.current?.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "nearest"
    });
  }, [messages, isTyping, settings.appearance.reducedMotion]);

  return (
    <div
      className="chat-messages"
      role="log"
      aria-live="polite"
    >
      {messages.map(message => {
        const meta = message.meta;
        const formattedTime = meta?.dataTimestamp
          ? formatObservedTime(meta.dataTimestamp, meta.timezone || "Asia/Kolkata")
          : null;

        return (
          <div
            key={message.id}
            className={`chat-message ${message.role}`}
          >
            <div className="chat-avatar">
              {message.role === "assistant"
                ? <Bot size={21} />
                : <UserRound size={21} />}
            </div>

            <div className="message-bubble">
              <div className="message-bubble-header">
                <span className="message-author">
                  {message.role === "assistant"
                    ? "AirWise AI"
                    : "You"}
                </span>

                {message.role === "assistant" && meta && (
                  <span
                    className={`message-mode-badge ${
                      meta.isGenerative ? "generative" : "fallback"
                    }`}
                  >
                    {meta.isGenerative ? (
                      <>
                        <Sparkles size={12} />
                        {meta.model ? `Gemini · ${meta.model}` : "Gemini AI"}
                      </>
                    ) : (
                      <>
                        <ShieldAlert size={12} />
                        Rule-Based Fallback
                      </>
                    )}
                  </span>
                )}
              </div>

              {message.role === "assistant" ? (
                <SafeMarkdown content={message.content} />
              ) : (
                <p>{message.content}</p>
              )}

              {message.role === "assistant" && meta && (
                <div className="message-meta-footer">
                  <p className="message-meta-source">
                    <Clock size={12} aria-hidden="true" />
                    <span>{meta.city}</span>
                    {typeof meta.aqi === "number" && (
                      <span> · AQI {meta.aqi} ({meta.aqiStatus})</span>
                    )}
                    {meta.dataSource && <span> · {meta.dataSource}</span>}
                    {formattedTime && <span> · {formattedTime}</span>}
                    {meta.dataFreshness && (
                      <span className="message-meta-freshness">
                        {" "}· Data: {meta.dataFreshness}
                      </span>
                    )}
                  </p>

                  {meta.fallbackReason && (
                    <p className="message-meta-note">
                      Fallback reason: {meta.fallbackReason}
                    </p>
                  )}

                  {Array.isArray(meta.safetyNotes) && meta.safetyNotes.length > 0 && (
                    <p className="message-meta-note">
                      {meta.safetyNotes[0]}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {isTyping && (
        <div className="chat-message assistant">
          <div className="chat-avatar">
            <Bot size={21} aria-hidden="true" />
          </div>

          <div
            className="typing-indicator-card"
            role="status"
            aria-live="polite"
          >
            <div className="typing-indicator" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <span className="typing-status-text">
              Analyzing {city} conditions...
            </span>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
