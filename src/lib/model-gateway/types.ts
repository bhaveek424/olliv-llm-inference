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

export interface ModelGateway {
  streamChatInference(
    messages: ChatMessage[],
  ): Promise<StreamChatInferenceResult>;
}
