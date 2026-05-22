# Stream NVIDIA NIM Inferences

## What to build

Add streaming assistant responses through a narrow Model Gateway boundary. NVIDIA NIM should be the only implemented Model Gateway in this slice, but the interface should make future Bedrock or Vertex AI implementations straightforward. Each assistant response should use a token-budgeted Inference Context selected from stored Conversation Messages.

This slice should make the chatbot usable end to end, but it does not need to persist telemetry yet.

## Acceptance criteria

- [ ] A stable Model Gateway interface exists for streaming chat Inferences.
- [ ] NVIDIA NIM is implemented as the first Model Gateway.
- [ ] The app records Model Gateway, Model Publisher, and model ID separately when an Inference is created.
- [ ] The chat API streams assistant responses to the UI.
- [ ] Assistant Messages are persisted after successful streaming.
- [ ] The Inference Context Builder stores full Conversation history but sends only a budgeted recent context to the Model Gateway.
- [ ] The newest user Message is always included in the Inference Context.
- [ ] Tests cover the Model Gateway boundary with mocked streaming responses.
- [ ] Tests cover Inference Context selection and budget behavior.

## Blocked by

- 001 Bootstrap Runnable App Shell
- 002 Create and Resume Conversations
