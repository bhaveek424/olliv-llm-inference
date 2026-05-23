import { describe, expect, it, vi } from "vitest";

import { createNvidiaNimGateway } from "./nvidia-nim";
import { collectStreamedAssistantText } from "./collect-streamed-text";

describe("NVIDIA NIM Model Gateway", () => {
  it("streams assistant text from an OpenAI-compatible response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        [
          'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":" there"}}]}\n\n',
          "data: [DONE]\n\n",
        ].join(""),
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        },
      ),
    );

    const gateway = createNvidiaNimGateway({
      apiKey: "test-key",
      baseUrl: "https://nim.test/v1",
      modelId: "meta/llama-3.1-8b-instruct",
      fetchImpl: fetchMock,
    });

    const result = await gateway.streamChatInference([
      { role: "user", content: "Hi" },
    ]);

    expect(await collectStreamedAssistantText(result)).toBe("Hello there");
    expect(result.metadata).toEqual({
      modelGateway: "nvidia-nim",
      modelPublisher: "meta",
      modelId: "meta/llama-3.1-8b-instruct",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://nim.test/v1/chat/completions",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer test-key",
        }),
      }),
    );
  });

  it("passes the abort signal to the upstream fetch request", async () => {
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn().mockImplementation((_url, init) => {
      capturedSignal = init?.signal;
      return new Promise<Response>(() => {});
    });

    const gateway = createNvidiaNimGateway({
      apiKey: "test-key",
      baseUrl: "https://nim.test/v1",
      modelId: "meta/llama-3.1-8b-instruct",
      fetchImpl: fetchMock,
    });

    const abortController = new AbortController();

    void gateway.streamChatInference([{ role: "user", content: "Hi" }], {
      signal: abortController.signal,
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(capturedSignal).toBe(abortController.signal);
  });
});
