"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { getOrCreateBrowserVisitorId } from "@/lib/browser-visitor";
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

  return `Conversation ${conversation.id.slice(0, 8)}`;
}

function visitorHeaders() {
  return {
    [VISITOR_ID_HEADER]: getOrCreateBrowserVisitorId(),
  };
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
      messages: Message[];
    };

    setSelectedConversationId(data.id);
    setMessages(data.messages);
    setError(null);
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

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

  return (
    <section className="workspace" aria-label="Application workspace">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h2>Conversations</h2>
          <button type="button" onClick={() => void handleCreateConversation()}>
            New Conversation
          </button>
        </div>

        {conversations.length === 0 ? (
          <p>No conversations yet.</p>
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
                    selectedConversationId === conversation.id ? "true" : undefined
                  }
                  onClick={() => void loadConversation(conversation.id)}
                >
                  {formatConversationLabel(conversation)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="main-panel">
        {error ? <p className="error-banner">{error}</p> : null}

        {!selectedConversationId ? (
          <div className="empty-state">
            <h2>Select or create a Conversation</h2>
            <p>
              Start a new Conversation or resume one from the sidebar to add
              Messages.
            </p>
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
              {messages.length === 0 ? (
                <p className="thread-empty">No messages yet.</p>
              ) : (
                messages.map((message) => (
                  <article
                    key={message.id}
                    className={`message message-${message.role}`}
                  >
                    <p className="message-role">
                      {message.role === "user" ? "You" : "Assistant"}
                    </p>
                    <p>{message.content}</p>
                  </article>
                ))
              )}
            </div>

            <form className="message-composer" onSubmit={handleSendMessage}>
              <label htmlFor="message-input">Message</label>
              <textarea
                id="message-input"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write a user message"
                rows={3}
              />
              <button type="submit" disabled={isStreaming}>
                {isStreaming ? "Streaming..." : "Send Message"}
              </button>
              {isStreaming ? (
                <button
                  type="button"
                  className="cancel-response-button"
                  onClick={() => void handleCancelResponse()}
                >
                  Cancel Response
                </button>
              ) : null}
            </form>
          </div>
        )}
      </section>
    </section>
  );
}
