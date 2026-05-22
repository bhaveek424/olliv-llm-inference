# Create and Resume Conversations

## What to build

Implement the first complete Conversation path without calling a Model Gateway. A browser-scoped anonymous user should be able to create a Conversation, add Messages, list prior Conversations, and resume a selected Conversation. Full Message content should be stored for the chatbot experience.

This slice creates the product data foundation that later Inferences and telemetry will attach to.

## Acceptance criteria

- [ ] The app creates or reuses an anonymous browser-scoped identity.
- [ ] A user can create a new Conversation from the UI.
- [ ] A user can add and persist user Messages to a Conversation.
- [ ] A user can list their prior Conversations.
- [ ] A user can resume a Conversation and see its persisted Messages.
- [ ] Conversations and Messages are stored in Postgres through Prisma.
- [ ] Tests cover Conversation creation, Message persistence, list, and resume behavior.

## Blocked by

- 001 Bootstrap Runnable App Shell
