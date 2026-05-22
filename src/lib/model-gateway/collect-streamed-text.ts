import type { StreamChatInferenceResult } from "./types";

export async function collectStreamedAssistantText(
  result: StreamChatInferenceResult,
) {
  let text = "";

  for await (const chunk of result.stream) {
    text += chunk;
  }

  return text;
}
