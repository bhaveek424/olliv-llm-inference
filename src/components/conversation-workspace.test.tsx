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
        screen.getByRole("button", { name: "Conversation conversa" }),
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
        screen.getByRole("button", { name: "Conversation conversa" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Conversation conversa" }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Message")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Hello there" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Message" }));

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
        screen.getByRole("button", { name: "Conversation conversa" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Conversation conversa" }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Message")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Hello there" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Message" }));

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
        screen.getByRole("button", { name: "Conversation conversa" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Conversation conversa" }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Message")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Hello there" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Message" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Cancel Response" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Partial")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Cancel Response" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Cancel Response" }),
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
