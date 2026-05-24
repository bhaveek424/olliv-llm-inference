"use client";

import {
  FormEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { getOrCreateBrowserVisitorId } from "@/lib/browser-visitor";
import { deriveConversationTitleFromMessage } from "@/lib/conversation-title";
import { consumeSseStream } from "@/lib/consume-sse-stream";
import { VISITOR_ID_HEADER } from "@/lib/visitor";

type ConversationSummary = {
  id: string;
  title: string | null;
  updatedAt: string;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

function formatConversationLabel(conversation: ConversationSummary) {
  if (conversation.title) {
    return conversation.title;
  }

  return "New chat";
}

function visitorHeaders() {
  return {
    [VISITOR_ID_HEADER]: getOrCreateBrowserVisitorId(),
  };
}

function SendIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 19V5" />
      <path d="m5 12 7-7 7 7" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <rect x="6" y="6" width="12" height="12" rx="1" />
    </svg>
  );
}

export function ConversationWorkspace() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);

  const loadConversations = useCallback(async () => {
    const response = await fetch("/api/conversations", {
      headers: visitorHeaders(),
    });

    if (!response.ok) {
      setError("Could not load conversations");
      return;
    }

    const data = (await response.json()) as { conversations: ConversationSummary[] };
    setConversations(data.conversations ?? []);
  }, []);

  const loadConversation = useCallback(async (conversationId: string) => {
    const response = await fetch(`/api/conversations/${conversationId}`, {
      headers: visitorHeaders(),
    });

    if (!response.ok) {
      setError("Could not load conversation");
      return;
    }

    const data = (await response.json()) as {
      id: string;
      title: string | null;
      messages: Message[];
    };

    setSelectedConversationId(data.id);
    setMessages(data.messages);
    if (data.title) {
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === data.id
            ? { ...conversation, title: data.title }
            : conversation,
        ),
      );
    }
    setError(null);
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages, isStreaming]);

  async function handleCreateConversation() {
    setError(null);

    const response = await fetch("/api/conversations", {
      method: "POST",
      headers: visitorHeaders(),
    });

    if (!response.ok) {
      setError("Could not create conversation");
      return;
    }

    const data = (await response.json()) as { id: string };
    await loadConversations();
    await loadConversation(data.id);
  }

  async function handleCancelResponse() {
    abortControllerRef.current?.abort();
  }

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedConversationId || !draft.trim() || isStreaming) {
      return;
    }

    setError(null);
    setIsStreaming(true);

    const content = draft;
    setDraft("");

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    const response = await fetch(
      `/api/conversations/${selectedConversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...visitorHeaders(),
        },
        body: JSON.stringify({ content }),
        signal: abortController.signal,
      },
    );

    if (!response.ok) {
      setIsStreaming(false);
      setDraft(content);
      setError("Could not send message");
      return;
    }

    try {
      let streamFailed = false;

      await consumeSseStream(response, (event, data) => {
        if (event === "user_message") {
          const payload = data as { message: Message };
          setMessages((current) => [...current, payload.message]);
          setConversations((current) =>
            current.map((conversation) =>
              conversation.id === selectedConversationId && !conversation.title
                ? {
                    ...conversation,
                    title: deriveConversationTitleFromMessage(
                      payload.message.content,
                    ),
                  }
                : conversation,
            ),
          );
          return;
        }

        if (event === "text_delta") {
          const payload = data as { delta: string };

          setMessages((current) => {
            const hasStreamingAssistant = current.some(
              (message) => message.id === "streaming-assistant",
            );

            if (!hasStreamingAssistant) {
              return [
                ...current,
                {
                  id: "streaming-assistant",
                  role: "assistant",
                  content: payload.delta,
                  createdAt: new Date().toISOString(),
                },
              ];
            }

            return current.map((message) =>
              message.id === "streaming-assistant"
                ? { ...message, content: message.content + payload.delta }
                : message,
            );
          });
          return;
        }

        if (event === "assistant_message") {
          const payload = data as { message: Message; cancelled?: boolean };
          setMessages((current) => [
            ...current.filter((message) => message.id !== "streaming-assistant"),
            payload.message,
          ]);
          return;
        }

        if (event === "error") {
          streamFailed = true;
          const payload = data as { error: string };
          setMessages((current) =>
            current.filter((message) => message.id !== "streaming-assistant"),
          );
          setError(payload.error);
        }
      });

      if (!streamFailed) {
        await loadConversations();
      }
    } catch (error) {
      const wasCancelled =
        error instanceof DOMException && error.name === "AbortError";

      if (wasCancelled && selectedConversationId) {
        await loadConversation(selectedConversationId);
        await loadConversations();
      } else {
        setMessages((current) =>
          current.filter((message) => message.id !== "streaming-assistant"),
        );
        setError("Could not stream assistant response");
        setDraft(content);
      }
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }

    event.preventDefault();
    composerRef.current?.requestSubmit();
  }

  const canSend = Boolean(draft.trim()) && !isStreaming;

  return (
    <section className="workspace" aria-label="Application workspace">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h2>Conversations</h2>
          <button type="button" onClick={() => void handleCreateConversation()}>
            New Conversation
          </button>
        </div>

        <div className="sidebar-body">
          {conversations.length === 0 ? (
            <p className="sidebar-empty">No conversations yet.</p>
          ) : (
            <ul className="conversation-list">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    className={
                      selectedConversationId === conversation.id
                        ? "conversation-item is-selected"
                        : "conversation-item"
                    }
                    aria-label={formatConversationLabel(conversation)}
                    aria-current={
                      selectedConversationId === conversation.id
                        ? "true"
                        : undefined
                    }
                    onClick={() => void loadConversation(conversation.id)}
                  >
                    {formatConversationLabel(conversation)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      <section className="main-panel">
        {error ? <p className="error-banner">{error}</p> : null}

        {!selectedConversationId ? (
          <div className="empty-state">
            <h2>Select or create a conversation</h2>
            <p>
              Start a new conversation or resume one from the sidebar to begin
              chatting.
            </p>
            <button
              type="button"
              className="empty-state-action"
              onClick={() => void handleCreateConversation()}
            >
              Start a conversation
            </button>
          </div>
        ) : (
          <div className="conversation-panel">
            <header className="conversation-header">
              <h2>
                {formatConversationLabel(
                  conversations.find(
                    (conversation) => conversation.id === selectedConversationId,
                  ) ?? {
                    id: selectedConversationId,
                    title: null,
                    updatedAt: new Date(0).toISOString(),
                  },
                )}
              </h2>
            </header>

            <div className="message-thread" aria-label="Conversation messages">
              <div className="message-thread-inner">
                {messages.length === 0 ? (
                  <div className="thread-empty">
                    <h3>How can I help?</h3>
                    <p>Send a message to start this conversation.</p>
                  </div>
                ) : (
                  messages.map((message) => (
                    <article
                      key={message.id}
                      className={`message message-${message.role}`}
                      aria-label={
                        message.role === "user" ? "Your message" : "Assistant message"
                      }
                    >
                      <div className="message-bubble">
                        <p className="message-content">{message.content}</p>
                      </div>
                    </article>
                  ))
                )}
                <div ref={threadEndRef} className="thread-end" />
              </div>
            </div>

            <form
              ref={composerRef}
              className="message-composer"
              onSubmit={handleSendMessage}
            >
              <div className="composer-surface">
                <label className="visually-hidden" htmlFor="message-input">
                  Message
                </label>
                <textarea
                  id="message-input"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Message Olliv"
                  rows={1}
                  disabled={isStreaming}
                />
                {isStreaming ? (
                  <button
                    type="button"
                    className="composer-action composer-action-stop"
                    aria-label="Stop response"
                    onClick={() => void handleCancelResponse()}
                  >
                    <StopIcon />
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="composer-action composer-action-send"
                    aria-label="Send message"
                    disabled={!canSend}
                  >
                    <SendIcon />
                  </button>
                )}
              </div>
            </form>
          </div>
        )}
      </section>
    </section>
  );
}
