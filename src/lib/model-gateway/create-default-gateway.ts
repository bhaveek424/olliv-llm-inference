import { createNvidiaNimGateway } from "./nvidia-nim";
import { loadModelGatewayConfig } from "./config";
import type { ModelGateway } from "./types";

export function createDefaultModelGateway(
  source: NodeJS.ProcessEnv = process.env,
): ModelGateway {
  const config = loadModelGatewayConfig(source);

  if (!config.nvidiaApiKey) {
    throw new Error("NVIDIA_API_KEY is required for streaming Inferences");
  }

  return createNvidiaNimGateway({
    apiKey: config.nvidiaApiKey,
    baseUrl: config.nvidiaNimBaseUrl,
    modelId: config.nvidiaModelId,
  });
}
