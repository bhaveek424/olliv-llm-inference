export const DEFAULT_NVIDIA_NIM_BASE_URL = "https://integrate.api.nvidia.com/v1";
export const DEFAULT_NVIDIA_MODEL_ID = "meta/llama-3.1-8b-instruct";
export const DEFAULT_INFERENCE_CONTEXT_MAX_CHARACTERS = 8_000;

export type ModelGatewayConfig = {
  nvidiaApiKey?: string;
  nvidiaNimBaseUrl: string;
  nvidiaModelId: string;
  inferenceContextMaxCharacters: number;
};

export function loadModelGatewayConfig(
  source: NodeJS.ProcessEnv = process.env,
): ModelGatewayConfig {
  const maxCharacters = Number.parseInt(
    source.INFERENCE_CONTEXT_MAX_CHARACTERS ?? "",
    10,
  );

  return {
    nvidiaApiKey: source.NVIDIA_API_KEY || undefined,
    nvidiaNimBaseUrl: source.NVIDIA_NIM_BASE_URL || DEFAULT_NVIDIA_NIM_BASE_URL,
    nvidiaModelId: source.NVIDIA_MODEL_ID || DEFAULT_NVIDIA_MODEL_ID,
    inferenceContextMaxCharacters: Number.isFinite(maxCharacters)
      ? maxCharacters
      : DEFAULT_INFERENCE_CONTEXT_MAX_CHARACTERS,
  };
}
