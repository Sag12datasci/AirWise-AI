
import {
  MessageSquare,
  Plus,
  Trash2,
  X,
  History
} from "lucide-react";

export default function ChatSidebar({
  conversations,
  activeId,
  onSelect,
  onDelete,
  onNewChat,
  onClearAll,
  onClose
}) {
        const savedConversations = conversations.filter(
    conversation => conversation.messages.some(
        message => message.role === "user"
    )
    );
  return (
    <aside className="chat-sidebar">

      <div className="chat-sidebar-header">
        <History size={20} />
        <h3>Chat History</h3>

        <button
          type="button"
          className="history-icon-button"
          onClick={onClose}
          aria-label="Close chat history"
        >
          <X size={20} />
        </button>
      </div>

      <button
        type="button"
        className="history-new-chat"
        onClick={onNewChat}
      >
        <Plus size={18} />
        New Conversation
      </button>

      <div className="conversation-list">

        {savedConversations.length === 0 && (
          <p className="history-empty">
            No conversations yet.
          </p>
        )}

        {savedConversations.map(conversation => (
          <div
            key={conversation.id}
            className={`conversation-item ${
              activeId === conversation.id
                ? "conversation-active"
                : ""
            }`}
          >
            <button
              type="button"
              className="conversation-select"
              onClick={() => onSelect(conversation.id)}
              aria-pressed={activeId === conversation.id}
            >
              <MessageSquare size={17} />

              <div className="conversation-info">
                <strong>{conversation.title}</strong>

                <span>
                  {new Date(
                    conversation.updatedAt
                  ).toLocaleDateString()}
                </span>
              </div>
            </button>

            <button
              type="button"
              className="conversation-delete"
              aria-label={`Delete ${conversation.title}`}
              onClick={event => {
                event.stopPropagation();
                onDelete(conversation.id);
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}

      </div>

      <button
        type="button"
        className="clear-history-button"
        onClick={onClearAll}
      >
        <Trash2 size={16} />
        Clear All History
      </button>

    </aside>
  );
}
