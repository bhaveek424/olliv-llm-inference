// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConversationWorkspace } from "./conversation-workspace";
import { VISITOR_ID_HEADER, VISITOR_ID_STORAGE_KEY } from "@/lib/visitor";

function createSseResponse(events: Array<{ event: string; data: unknown }>) {
  const body = events
    .map(
      (entry) =>
        `event: ${entry.event}\ndata: ${JSON.stringify(entry.data)}\n\n`,
    )
    .join("");

  return {
    ok: true,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === "content-type" ? "text/event-stream" : null,
    },
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(body));
        controller.close();
      },
    }),
  };
}

describe("ConversationWorkspace", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("creates a new Conversation from the UI", async () => {
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, "visitor-1");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ conversations: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "conversation-1" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: null,
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "conversation-1", messages: [] }),
      });

    vi.stubGlobal("fetch", fetchMock);

    render(<ConversationWorkspace />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "New Conversation" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "New Conversation" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "New chat" }),
      ).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/conversations", {
      headers: { [VISITOR_ID_HEADER]: "visitor-1" },
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/conversations", {
      method: "POST",
      headers: { [VISITOR_ID_HEADER]: "visitor-1" },
    });
  });

  it("renders conversations and messages after selecting a conversation", async () => {
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, "visitor-1");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: "Planning session",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "conversation-1",
          messages: [
            {
              id: "message-user-1",
              role: "user",
              content: "What is Olliv?",
              createdAt: "2026-01-01T00:00:00.000Z",
            },
            {
              id: "message-assistant-1",
              role: "assistant",
              content: "Olliv is an inference logging workspace.",
              createdAt: "2026-01-01T00:00:01.000Z",
            },
          ],
        }),
      });

    vi.stubGlobal("fetch", fetchMock);

    render(<ConversationWorkspace />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Planning session" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Planning session" }));

    await waitFor(() => {
      expect(screen.getByText("What is Olliv?")).toBeInTheDocument();
      expect(
        screen.getByText("Olliv is an inference logging workspace."),
      ).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Planning session" })).toBeInTheDocument();
    });
  });

  it("names the conversation from the first user message", async () => {
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, "visitor-1");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: null,
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "conversation-1", messages: [] }),
      })
      .mockResolvedValueOnce(
        createSseResponse([
          {
            event: "user_message",
            data: {
              message: {
                id: "message-user-1",
                role: "user",
                content: "How do I deploy Olliv?",
                createdAt: "2026-01-01T00:00:00.000Z",
              },
            },
          },
          {
            event: "assistant_message",
            data: {
              message: {
                id: "message-assistant-1",
                role: "assistant",
                content: "Use pnpm build.",
                createdAt: "2026-01-01T00:00:01.000Z",
              },
            },
          },
        ]),
      )
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: "How do I deploy Olliv?",
              updatedAt: "2026-01-02T00:00:00.000Z",
            },
          ],
        }),
      });

    vi.stubGlobal("fetch", fetchMock);

    render(<ConversationWorkspace />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "New chat" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "New chat" }));

    fireEvent.change(await screen.findByLabelText("Message"), {
      target: { value: "How do I deploy Olliv?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "How do I deploy Olliv?" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "How do I deploy Olliv?" }),
      ).toBeInTheDocument();
    });
  });

  it("renders streamed assistant content when a Message is sent", async () => {
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, "visitor-1");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: null,
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "conversation-1", messages: [] }),
      })
      .mockResolvedValueOnce(
        createSseResponse([
          {
            event: "user_message",
            data: {
              message: {
                id: "message-user-1",
                role: "user",
                content: "Hello there",
                createdAt: "2026-01-01T00:00:00.000Z",
              },
            },
          },
          { event: "text_delta", data: { delta: "Hi" } },
          { event: "text_delta", data: { delta: "!" } },
          {
            event: "assistant_message",
            data: {
              message: {
                id: "message-assistant-1",
                role: "assistant",
                content: "Hi!",
                createdAt: "2026-01-01T00:00:01.000Z",
              },
              inference: {
                id: "inference-1",
                modelGateway: "nvidia-nim",
                modelPublisher: "meta",
                modelId: "meta/llama-3.1-8b-instruct",
              },
            },
          },
        ]),
      )
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: null,
              updatedAt: "2026-01-02T00:00:00.000Z",
            },
          ],
        }),
      });

    vi.stubGlobal("fetch", fetchMock);

    render(<ConversationWorkspace />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "New chat" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "New chat" }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Message")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Hello there" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(screen.getByText("Hello there")).toBeInTheDocument();
      expect(screen.getByText("Hi!")).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/conversations/conversation-1/messages",
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [VISITOR_ID_HEADER]: "visitor-1",
        },
        body: JSON.stringify({ content: "Hello there" }),
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it("sends on Enter and preserves newline on Shift+Enter", async () => {
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, "visitor-1");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: null,
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "conversation-1", messages: [] }),
      })
      .mockResolvedValueOnce(
        createSseResponse([
          {
            event: "user_message",
            data: {
              message: {
                id: "message-user-1",
                role: "user",
                content: "Line one\nLine two",
                createdAt: "2026-01-01T00:00:00.000Z",
              },
            },
          },
          {
            event: "assistant_message",
            data: {
              message: {
                id: "message-assistant-1",
                role: "assistant",
                content: "Got it",
                createdAt: "2026-01-01T00:00:01.000Z",
              },
            },
          },
        ]),
      )
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: null,
              updatedAt: "2026-01-02T00:00:00.000Z",
            },
          ],
        }),
      });

    vi.stubGlobal("fetch", fetchMock);

    render(<ConversationWorkspace />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "New chat" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "New chat" }),
    );

    const textarea = await screen.findByLabelText("Message");

    fireEvent.change(textarea, { target: { value: "Line one" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
    fireEvent.change(textarea, { target: { value: "Line one\n" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
    fireEvent.change(textarea, { target: { value: "Line one\nLine two" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    await waitFor(() => {
      expect(screen.getByText("Got it")).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/conversations/conversation-1/messages",
      expect.objectContaining({
        body: JSON.stringify({ content: "Line one\nLine two" }),
      }),
    );
  });

  it("removes the temporary assistant Message when streaming fails", async () => {
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, "visitor-1");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: null,
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "conversation-1", messages: [] }),
      })
      .mockResolvedValueOnce(
        createSseResponse([
          {
            event: "user_message",
            data: {
              message: {
                id: "message-user-1",
                role: "user",
                content: "Hello there",
                createdAt: "2026-01-01T00:00:00.000Z",
              },
            },
          },
          { event: "text_delta", data: { delta: "partial" } },
          { event: "error", data: { error: "stream dropped" } },
        ]),
      );

    vi.stubGlobal("fetch", fetchMock);

    render(<ConversationWorkspace />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "New chat" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "New chat" }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Message")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Hello there" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(screen.getByText("stream dropped")).toBeInTheDocument();
    });

    expect(screen.queryByText("partial")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("shows a cancel action while streaming and reloads the Conversation after cancellation", async () => {
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, "visitor-1");

    function createAbortableSseResponse(
      events: Array<{ event: string; data: unknown }>,
      signal?: AbortSignal,
    ) {
      const body = events
        .map(
          (entry) =>
            `event: ${entry.event}\ndata: ${JSON.stringify(entry.data)}\n\n`,
        )
        .join("");

      return {
        ok: true,
        headers: {
          get: (name: string) =>
            name.toLowerCase() === "content-type" ? "text/event-stream" : null,
        },
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(body));
            signal?.addEventListener(
              "abort",
              () => {
                controller.error(
                  new DOMException("The operation was aborted", "AbortError"),
                );
              },
              { once: true },
            );
          },
        }),
      };
    }

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: null,
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "conversation-1", messages: [] }),
      })
      .mockImplementationOnce((_url, init?: RequestInit) =>
        Promise.resolve(
          createAbortableSseResponse(
            [
              {
                event: "user_message",
                data: {
                  message: {
                    id: "message-user-1",
                    role: "user",
                    content: "Hello there",
                    createdAt: "2026-01-01T00:00:00.000Z",
                  },
                },
              },
              { event: "text_delta", data: { delta: "Partial" } },
            ],
            init?.signal ?? undefined,
          ),
        ),
      )
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "conversation-1",
          messages: [
            {
              id: "message-user-1",
              role: "user",
              content: "Hello there",
              createdAt: "2026-01-01T00:00:00.000Z",
            },
            {
              id: "message-assistant-partial",
              role: "assistant",
              content: "Partial",
              createdAt: "2026-01-01T00:00:01.000Z",
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          conversations: [
            {
              id: "conversation-1",
              title: null,
              updatedAt: "2026-01-02T00:00:00.000Z",
            },
          ],
        }),
      });

    vi.stubGlobal("fetch", fetchMock);

    render(<ConversationWorkspace />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "New chat" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "New chat" }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Message")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Hello there" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Stop response" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Partial")).toBeInTheDocument();
    });

    expect(
      screen.queryByRole("button", { name: "Send message" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Stop response" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Stop response" }),
      ).not.toBeInTheDocument();
      expect(screen.getByText("Partial")).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/conversations/conversation-1",
      expect.objectContaining({
        headers: { [VISITOR_ID_HEADER]: "visitor-1" },
      }),
    );
  });
});
