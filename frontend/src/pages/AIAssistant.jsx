import { useState, useRef, useEffect } from "react";
import { AlertCircle, RefreshCw, ShieldCheck, MapPin } from "lucide-react";

import ChatHeader from "../components/assistant/ChatHeader";
import ChatMessages from "../components/assistant/ChatMessages";
import ChatInput from "../components/assistant/ChatInput";
import SuggestedPrompts from "../components/assistant/SuggestedPrompts";
import ChatSidebar from "../components/assistant/ChatSidebar";

import { welcomeMessage } from "../data/assistantData";
import useSettings from "../hooks/useSettings";
import {
  loadAiPreferencesConsent,
  saveAiPreferencesConsent,
  requestAssistantReply,
  requestAiHealthStatus
} from "../services/assistantService";

import {
  createConversation,
  loadConversations,
  saveConversations,
  generateChatTitle
} from "../utils/chatStorage";

import "../styles/assistant.css";

export default function AIAssistant() {
  const { settings } = useSettings();
  const city = settings.location.city;

  const [conversations, setConversations] = useState(() => {
    const saved = loadConversations();
    return saved.length ? saved : [createConversation()];
  });

  const [activeId, setActiveId] = useState(() => conversations[0]?.id);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [typingIds, setTypingIds] = useState({});
  const [failedRequests, setFailedRequests] = useState({});
  const [storageError, setStorageError] = useState(false);
  const [preferencesConsent, setPreferencesConsent] = useState(
    loadAiPreferencesConsent
  );
  const [aiStatus, setAiStatus] = useState(null);
  const [latestContext, setLatestContext] = useState(null);

  const conversationsRef = useRef(conversations);
  const pendingControllersRef = useRef(new Map());
  const historyToggleRef = useRef(null);

  useEffect(() => {
    if (!historyOpen) return;
    function handleHistoryEscape(event) {
      if (event.key === "Escape") {
        setHistoryOpen(false);
        requestAnimationFrame(() => {
          historyToggleRef.current?.focus();
        });
      }
    }
    document.addEventListener("keydown", handleHistoryEscape);
    return () => document.removeEventListener("keydown", handleHistoryEscape);
  }, [historyOpen]);

  useEffect(() => {
    const controller = new AbortController();
    requestAiHealthStatus({ signal: controller.signal })
      .then(health => {
        if (controller.signal.aborted) return;
        const integrations = health?.integrations;
        setAiStatus({
          offline: false,
          aiMode: integrations?.ai_mode || "fallback",
          model: integrations?.ai_model || null,
          reason: integrations?.ai_status_reason || null
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setAiStatus({
          offline: true,
          aiMode: "fallback",
          model: null,
          reason: "Backend service unavailable."
        });
      });

    return () => controller.abort();
  }, [city]);

  useEffect(() => {
    const controllers = pendingControllersRef.current;
    return () => {
      controllers.forEach(controller => controller.abort());
      controllers.clear();
    };
  }, []);

  const activeConversation = conversations.find(
    conversation => conversation.id === activeId
  );

  const messages = activeConversation?.messages || [welcomeMessage];
  const isTyping = Boolean(typingIds[activeId]);
  const activeFailure = failedRequests[activeId] || null;

  function updateConversations(updater) {
    const next = updater(conversationsRef.current);
    conversationsRef.current = next;
    setConversations(next);
    setStorageError(!saveConversations(next));
  }

  function handleConsentToggle() {
    setPreferencesConsent(prev => {
      const next = !prev;
      saveAiPreferencesConsent(next);
      return next;
    });
  }

  function handleNewChat() {
    const conversation = createConversation();

    updateConversations(previous => [conversation, ...previous]);
    setActiveId(conversation.id);
    setHistoryOpen(false);
  }

  function handleSelect(id) {
    setActiveId(id);
    setHistoryOpen(false);
  }

  function abortConversationRequest(id) {
    const controller = pendingControllersRef.current.get(id);
    if (controller) {
      controller.abort();
      pendingControllersRef.current.delete(id);
    }
    setTypingIds(prev => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  function handleDelete(id) {
    if (!window.confirm("Delete this conversation?")) {
      return;
    }

    abortConversationRequest(id);
    setFailedRequests(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });

    const remaining = conversationsRef.current.filter(
      conversation => conversation.id !== id
    );

    if (remaining.length === 0) {
      const newConversation = createConversation();
      updateConversations(() => [newConversation]);
      setActiveId(newConversation.id);
      return;
    }

    updateConversations(() => remaining);

    if (
      activeId === id ||
      !remaining.some(conversation => conversation.id === activeId)
    ) {
      setActiveId(remaining[0].id);
    }
  }

  function handleClearAll() {
    if (!window.confirm("Delete all chat history?")) {
      return;
    }

    pendingControllersRef.current.forEach(controller => controller.abort());
    pendingControllersRef.current.clear();
    setTypingIds({});
    setFailedRequests({});

    const conversation = createConversation();
    updateConversations(() => [conversation]);
    setActiveId(conversation.id);
    setHistoryOpen(false);
  }

  async function handleSend(rawContent, { isRetry = false } = {}) {
    const trimmed = String(rawContent || "").trim();
    const conversationId = activeId;

    if (
      !trimmed ||
      !activeConversation ||
      pendingControllersRef.current.has(conversationId)
    ) {
      return;
    }

    const controller = new AbortController();
    pendingControllersRef.current.set(conversationId, controller);

    setFailedRequests(prev => {
      if (!prev[conversationId]) return prev;
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });

    const priorMessages = activeConversation.messages || [];

    if (!isRetry) {
      const userMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        timestamp: new Date().toISOString()
      };

      updateConversations(previous =>
        previous.map(conversation =>
          conversation.id === conversationId
            ? {
                ...conversation,
                title: conversation.messages.some(
                  message => message.role === "user"
                )
                  ? conversation.title
                  : generateChatTitle(trimmed),
                updatedAt: new Date().toISOString(),
                messages: [...conversation.messages, userMessage]
              }
            : conversation
        )
      );
    }

    setTypingIds(prev => ({ ...prev, [conversationId]: true }));

    try {
      const response = await requestAssistantReply(
        {
          message: trimmed,
          city,
          history: priorMessages,
          conversationId,
          preferencesConsent,
          healthPreferences: settings.health,
          temperatureUnit: settings.appearance.temperatureUnit
        },
        { signal: controller.signal }
      );

      if (
        controller.signal.aborted ||
        !conversationsRef.current.some(item => item.id === conversationId)
      ) {
        return;
      }

      const assistantMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: response.reply,
        timestamp: response.timestamp || new Date().toISOString(),
        meta: {
          city: response.city,
          provider: response.provider,
          model: response.model,
          mode: response.mode,
          isGenerative: Boolean(response.is_generative),
          isFallback: Boolean(response.is_fallback),
          fallbackReason: response.fallback_reason || null,
          dataSource: response.data_source,
          dataTimestamp: response.data_timestamp,
          dataFreshness: response.data_freshness,
          aqi: response.context_summary?.aqi ?? null,
          aqiStatus: response.context_summary?.aqi_status || null,
          timezone: response.context_summary?.timezone || "Asia/Kolkata",
          preferencesShared: Boolean(response.preferences_shared),
          safetyNotes: response.safety_notes || [],
          disclaimer: response.disclaimer
        }
      };

      updateConversations(previous =>
        previous.map(conversation =>
          conversation.id === conversationId
            ? {
                ...conversation,
                updatedAt: new Date().toISOString(),
                messages: [...conversation.messages, assistantMessage]
              }
            : conversation
        )
      );

      setAiStatus({
        offline: false,
        aiMode: response.is_generative ? "generative" : "fallback",
        model: response.model || null,
        reason: response.fallback_reason || null
      });

      if (response.context_summary) {
        setLatestContext(response.context_summary);
      }
    } catch (error) {
      if (
        !conversationsRef.current.some(item => item.id === conversationId)
      ) {
        return;
      }

      const isCancelled = error?.code === "REQUEST_CANCELLED";
      const retryHint =
        error?.status === 429 && error?.retryAfter
          ? ` Please wait ~${error.retryAfter}s before retrying.`
          : "";

      setFailedRequests(prev => ({
        ...prev,
        [conversationId]: {
          message: trimmed,
          error: isCancelled
            ? "Response generation was cancelled."
            : `${error?.message || "Unable to reach the AirWise AI backend."}${retryHint}`,
          code: error?.code || "ERROR"
        }
      }));

      if (error?.code === "NETWORK_ERROR") {
        setAiStatus({
          offline: true,
          aiMode: "fallback",
          model: null,
          reason: "Backend service unavailable."
        });
      }
    } finally {
      if (pendingControllersRef.current.get(conversationId) === controller) {
        pendingControllersRef.current.delete(conversationId);
      }
      setTypingIds(prev => {
        if (!prev[conversationId]) return prev;
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
    }
  }

  return (
    <section className="assistant-page">
      <ChatHeader
        city={city}
        aiStatus={aiStatus}
        onNewChat={handleNewChat}
        onToggleHistory={() => setHistoryOpen(previous => !previous)}
        historyOpen={historyOpen}
        historyToggleRef={historyToggleRef}
      />

      <div className="assistant-context-bar">
        <div className="assistant-context-info">
          <MapPin size={15} />
          <span>
            Context: <strong>{latestContext?.city || city}</strong>
            {typeof latestContext?.aqi === "number"
              ? ` · AQI ${latestContext.aqi} (${latestContext.aqi_status})`
              : ""}
            {latestContext?.source ? ` · ${latestContext.source}` : ""}
          </span>
        </div>

        <label className="assistant-consent-toggle">
          <input
            id="assistant-preferences-consent"
            name="preferencesConsent"
            type="checkbox"
            checked={preferencesConsent}
            onChange={handleConsentToggle}
          />
          <ShieldCheck size={15} />
          <span>
            Share health preferences ({settings.health.sensitivity})
          </span>
        </label>
      </div>

      <div className="assistant-workspace">
        {historyOpen && (
          <>
            <button
              type="button"
              className="history-backdrop"
              aria-label="Close chat history"
              onClick={() => setHistoryOpen(false)}
            />

            <ChatSidebar
              conversations={conversations}
              activeId={activeId}
              onSelect={handleSelect}
              onDelete={handleDelete}
              onNewChat={handleNewChat}
              onClearAll={handleClearAll}
              onClose={() => setHistoryOpen(false)}
            />
          </>
        )}

        <div className="assistant-chat-panel">
          {storageError && (
            <p className="chat-storage-warning" role="alert">
              Chat history could not be saved on this device.
            </p>
          )}

          <div className="assistant-body">
            {messages.length === 1 && !isTyping ? (
              <SuggestedPrompts
                onSelect={prompt => handleSend(prompt)}
                disabled={isTyping}
              />
            ) : (
              <ChatMessages
                messages={messages}
                isTyping={isTyping}
                city={city}
              />
            )}
          </div>

          {activeFailure && !isTyping && (
            <div className="assistant-error-banner" role="alert">
              <div className="assistant-error-text">
                <AlertCircle size={17} />
                <span>{activeFailure.error}</span>
              </div>

              <button
                type="button"
                className="assistant-retry-button"
                onClick={() =>
                  handleSend(activeFailure.message, { isRetry: true })
                }
              >
                <RefreshCw size={14} />
                Retry
              </button>
            </div>
          )}

          <ChatInput
            key={activeId}
            onSend={msg => handleSend(msg)}
            onCancel={() => abortConversationRequest(activeId)}
            isTyping={isTyping}
          />
        </div>
      </div>
    </section>
  );
}
