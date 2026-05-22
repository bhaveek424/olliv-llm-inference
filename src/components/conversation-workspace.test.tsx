// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConversationWorkspace } from "./conversation-workspace";
import { VISITOR_ID_HEADER, VISITOR_ID_STORAGE_KEY } from "@/lib/visitor";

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

  it("persists a user Message in the selected Conversation", async () => {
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
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          message: {
            id: "message-1",
            role: "user",
            content: "Hello there",
            createdAt: "2026-01-01T00:00:00.000Z",
          },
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
      expect(screen.getByText("Hello there")).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/conversations/conversation-1/messages",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [VISITOR_ID_HEADER]: "visitor-1",
        },
        body: JSON.stringify({ content: "Hello there" }),
      },
    );
  });
});
