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
    async streamChatInference(messages, options) {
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
        signal: options?.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`NVIDIA NIM request failed with status ${response.status}`);
      }

      return {
        metadata,
        stream: parseOpenAiStream(response.body, options?.signal),
      };
    },
  };
}

async function* parseOpenAiStream(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      if (signal?.aborted) {
        break;
      }

      const { done, value } = await readWithAbortSignal(reader, signal);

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
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

async function readWithAbortSignal(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  signal?: AbortSignal,
) {
  if (!signal) {
    return reader.read();
  }

  if (signal.aborted) {
    return { done: true as const, value: undefined };
  }

  return Promise.race([
    reader.read(),
    new Promise<ReadableStreamReadResult<Uint8Array>>((resolve) => {
      signal.addEventListener(
        "abort",
        () => {
          void reader.cancel().catch(() => undefined);
          resolve({ done: true, value: undefined });
        },
        { once: true },
      );
    }),
  ]);
}
