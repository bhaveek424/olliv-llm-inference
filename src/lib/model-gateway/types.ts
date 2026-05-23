export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ModelGatewayMetadata = {
  modelGateway: string;
  modelPublisher: string;
  modelId: string;
};

export type StreamChatInferenceResult = {
  metadata: ModelGatewayMetadata;
  stream: AsyncIterable<string>;
};

export type StreamChatInferenceOptions = {
  signal?: AbortSignal;
};

export interface ModelGateway {
  streamChatInference(
    messages: ChatMessage[],
    options?: StreamChatInferenceOptions,
  ): Promise<StreamChatInferenceResult>;
}
