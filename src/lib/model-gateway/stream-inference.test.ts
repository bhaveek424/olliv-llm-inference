import { describe, expect, it } from "vitest";

import { collectStreamedAssistantText } from "./collect-streamed-text";
import type { ModelGateway } from "./types";

describe("Model Gateway streaming", () => {
  it("yields assistant text from a streaming Inference", async () => {
    const gateway: ModelGateway = {
      streamChatInference: async () => ({
        metadata: {
          modelGateway: "nvidia-nim",
          modelPublisher: "meta",
          modelId: "meta/llama-3.1-8b-instruct",
        },
        stream: (async function* () {
          yield "Hello";
          yield ", world";
        })(),
      }),
    };

    const result = await gateway.streamChatInference([
      { role: "user", content: "Hi" },
    ]);

    expect(await collectStreamedAssistantText(result)).toBe("Hello, world");
    expect(result.metadata).toEqual({
      modelGateway: "nvidia-nim",
      modelPublisher: "meta",
      modelId: "meta/llama-3.1-8b-instruct",
    });
  });
});
