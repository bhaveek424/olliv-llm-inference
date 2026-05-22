# LLM Inference Logging

This context covers a chatbot application that records telemetry about each model call. The language distinguishes user-visible chat concepts from telemetry emitted about foundation-model inference.

## Language

**Conversation**:
A user-visible chat thread containing an ordered sequence of **Messages**. A **Conversation** may contain many **Inferences**, but the user experiences it as one continuing exchange.
_Avoid_: Session, chat, thread

**Message**:
A single user or assistant entry inside a **Conversation**.
_Avoid_: Turn, utterance, prompt

**Inference**:
One foundation-model call made to generate or stream an assistant response for a **Conversation**.
_Avoid_: Completion, request, generation

**Inference Event**:
The telemetry record emitted for an **Inference**, including its outcome and observable metadata.
_Avoid_: Log, trace, span

**Inference Lifecycle Event**:
An **Inference Event** that records one moment in an **Inference**, such as start, first token, completion, failure, or cancellation.
_Avoid_: Log line, callback, metric

**Telemetry Preview**:
A short redacted excerpt of **Message** content stored in telemetry for debugging and dashboards. A **Telemetry Preview** is not the canonical **Message** content.
_Avoid_: Full prompt, full response, transcript

**Inference Context**:
The subset of a **Conversation** sent to a **Model Gateway** for one **Inference**. It is smaller than the full stored **Conversation** and is selected to fit the configured context budget.
_Avoid_: Memory, history, prompt

**Cancelled Inference**:
An **Inference** intentionally stopped before the **Model Gateway** completed its response. A **Cancelled Inference** may still produce a partial assistant **Message**.
_Avoid_: Cancelled conversation, stopped chat

**Ingestion API**:
The boundary that accepts **Inference Events** from the application and turns them into stored telemetry.
_Avoid_: Collector, webhook, logger

**Model Gateway**:
The external API surface used to run an **Inference**. A **Model Gateway** may expose models from many **Model Publishers**.
_Avoid_: Provider, vendor

**Model Publisher**:
The organization or project that produced the model used for an **Inference**.
_Avoid_: Provider, vendor

## Example Dialogue

Developer: "When the user opens an old chat, do we resume a Conversation or create a new one?"

Domain expert: "We resume the Conversation. New Messages can be added to it, and each assistant response creates a new Inference."

Developer: "If the model fails, do we still create an Inference Event?"

Domain expert: "Yes. The Inference Event records the failed Inference so the dashboard can show errors for that Conversation."

Developer: "Can one Inference produce more than one telemetry record?"

Domain expert: "Yes. Each milestone is an Inference Lifecycle Event, and together they describe the Inference."

Developer: "Can telemetry contain the full user prompt so debugging is easier?"

Domain expert: "No. Telemetry stores a Telemetry Preview; full Message content belongs to the Conversation store."

Developer: "If we call NVIDIA NIM for a Meta Llama model, who is the provider?"

Domain expert: "Use precise terms: NVIDIA NIM is the Model Gateway, Meta is the Model Publisher, and the model ID identifies the model that handled the Inference."

Developer: "When the user resumes a long Conversation, do we send the entire Conversation back to the model?"

Domain expert: "No. The Conversation stays stored, but each Inference uses a smaller Inference Context selected from the recent Messages."

Developer: "The user clicked cancel while the assistant was streaming. Did they cancel the Conversation?"

Domain expert: "No. They created a Cancelled Inference. The Conversation still exists and can continue."
