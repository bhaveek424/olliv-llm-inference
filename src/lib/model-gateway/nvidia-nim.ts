import type { ModelGateway, ModelGatewayMetadata } from "./types";

export type NvidiaNimGatewayConfig = {
  apiKey: string;
  baseUrl: string;
  modelId: string;
  fetchImpl?: typeof fetch;
};

type OpenAiStreamChunk = {
  choices?: Array<{
    delta?: {
      content?: string;
    };
  }>;
};

export function modelPublisherFromModelId(modelId: string) {
  const [publisher] = modelId.split("/");
  return publisher || "unknown";
}

export function createNvidiaNimGateway(
  config: NvidiaNimGatewayConfig,
): ModelGateway {
  const fetchImpl = config.fetchImpl ?? fetch;

  return {
    async streamChatInference(messages) {
      const metadata: ModelGatewayMetadata = {
        modelGateway: "nvidia-nim",
        modelPublisher: modelPublisherFromModelId(config.modelId),
        modelId: config.modelId,
      };

      const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({
          model: config.modelId,
          messages,
          stream: true,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`NVIDIA NIM request failed with status ${response.status}`);
      }

      return {
        metadata,
        stream: parseOpenAiStream(response.body),
      };
    },
  };
}

async function* parseOpenAiStream(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    while (true) {
      const boundary = buffer.indexOf("\n\n");

      if (boundary === -1) {
        break;
      }

      const rawEvent = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);

      for (const line of rawEvent.split("\n")) {
        if (!line.startsWith("data: ")) {
          continue;
        }

        const payload = line.slice(6).trim();

        if (!payload || payload === "[DONE]") {
          continue;
        }

        const chunk = JSON.parse(payload) as OpenAiStreamChunk;
        const content = chunk.choices?.[0]?.delta?.content;

        if (content) {
          yield content;
        }
      }
    }
  }
}
