import type { Prisma, PrismaClient } from "@prisma/client";

export const DEMO_SEED_IDS = {
  visitorId: "demo-visitor-1",
  conversations: {
    offsite: "demo-conversation-offsite",
    api: "demo-conversation-api",
    email: "demo-conversation-email",
  },
} as const;

function getDemoBaseTime() {
  return new Date(Date.now() - 60 * 60_000);
}

type DemoInferenceSpec = {
  id: string;
  conversationId: string;
  assistantMessageId: string | null;
  modelGateway: string;
  modelPublisher: string;
  modelId: string;
  status: "completed" | "failed" | "cancelled";
  createdAt: Date;
  startedAt: Date;
  firstTokenAt: Date | null;
  completedAt: Date | null;
  latencyMs: number | null;
  timeToFirstTokenMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  metadata: Prisma.InputJsonValue;
};

type DemoMessageSpec = {
  id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
};

type DemoConversationSpec = {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
};

type DemoInferenceEventSpec = {
  id: string;
  eventId: string;
  inferenceId: string;
  eventType: string;
  schemaVersion: number;
  payload: Prisma.InputJsonValue;
  occurredAt: Date;
};

export type DemoSeedSpecification = {
  visitorId: string;
  conversations: DemoConversationSpec[];
  messages: DemoMessageSpec[];
  inferences: DemoInferenceSpec[];
  inferenceEvents: DemoInferenceEventSpec[];
};

export type SeedDemoDataResult = {
  visitorId: string;
  conversationCount: number;
  messageCount: number;
  inferenceCount: number;
  completedCount: number;
  failedCount: number;
  cancelledCount: number;
  inferenceEventCount: number;
};

export type SeedDemoDataDb = Pick<
  PrismaClient,
  | "visitor"
  | "conversation"
  | "message"
  | "inference"
  | "inferenceEvent"
  | "$transaction"
>;

function atMinute(baseTime: Date, minuteOffset: number) {
  return new Date(baseTime.getTime() + minuteOffset * 60_000);
}

function lifecyclePayload(
  eventType: string,
  inference: DemoInferenceSpec,
  occurredAt: Date,
  extras: Record<string, unknown> = {},
) {
  return {
    schemaVersion: 1,
    eventId: `demo-event-${inference.id}-${eventType}`,
    eventType,
    inferenceId: inference.id,
    conversationId: inference.conversationId,
    occurredAt: occurredAt.toISOString(),
    modelGateway: inference.modelGateway,
    modelPublisher: inference.modelPublisher,
    modelId: inference.modelId,
    ...extras,
  };
}

export function getDemoSeedSpecification(): DemoSeedSpecification {
  const demoBaseTime = getDemoBaseTime();

  const conversations: DemoConversationSpec[] = [
    {
      id: DEMO_SEED_IDS.conversations.offsite,
      title: "Team offsite planning",
      createdAt: atMinute(demoBaseTime, 0),
      updatedAt: atMinute(demoBaseTime, 18),
    },
    {
      id: DEMO_SEED_IDS.conversations.api,
      title: "API integration troubleshooting",
      createdAt: atMinute(demoBaseTime, 30),
      updatedAt: atMinute(demoBaseTime, 34),
    },
    {
      id: DEMO_SEED_IDS.conversations.email,
      title: "Draft customer update email",
      createdAt: atMinute(demoBaseTime, 50),
      updatedAt: atMinute(demoBaseTime, 53),
    },
  ];

  const messages: DemoMessageSpec[] = [
    {
      id: "demo-message-offsite-user-1",
      conversationId: DEMO_SEED_IDS.conversations.offsite,
      role: "user",
      content:
        "Can you suggest activities for a 20-person engineering offsite in Austin?",
      createdAt: atMinute(demoBaseTime, 1),
    },
    {
      id: "demo-message-offsite-assistant-1",
      conversationId: DEMO_SEED_IDS.conversations.offsite,
      role: "assistant",
      content:
        "Mix structured workshops with outdoor time. Start with a roadmap review, then do a problem-solving breakout, and finish with a lightweight social activity.",
      createdAt: atMinute(demoBaseTime, 3),
    },
    {
      id: "demo-message-offsite-user-2",
      conversationId: DEMO_SEED_IDS.conversations.offsite,
      role: "user",
      content: "What should the day-two agenda look like if we want more focus time?",
      createdAt: atMinute(demoBaseTime, 10),
    },
    {
      id: "demo-message-offsite-assistant-2",
      conversationId: DEMO_SEED_IDS.conversations.offsite,
      role: "assistant",
      content:
        "Keep day two lighter: one planning block, one retrospective, and open office hours before travel.",
      createdAt: atMinute(demoBaseTime, 12),
    },
    {
      id: "demo-message-api-user-1",
      conversationId: DEMO_SEED_IDS.conversations.api,
      role: "user",
      content:
        "Our integration keeps failing with 429 responses from the model gateway. Any quick checks?",
      createdAt: atMinute(demoBaseTime, 31),
    },
    {
      id: "demo-message-email-user-1",
      conversationId: DEMO_SEED_IDS.conversations.email,
      role: "user",
      content: "Draft a short customer update about the planned maintenance window.",
      createdAt: atMinute(demoBaseTime, 51),
    },
    {
      id: "demo-message-email-assistant-partial",
      conversationId: DEMO_SEED_IDS.conversations.email,
      role: "assistant",
      content: "Subject: Planned maintenance on Saturday\n\nHi team,\n\nWe will",
      createdAt: atMinute(demoBaseTime, 52),
    },
  ];

  const inferences: DemoInferenceSpec[] = [
    {
      id: "demo-inference-offsite-1",
      conversationId: DEMO_SEED_IDS.conversations.offsite,
      assistantMessageId: "demo-message-offsite-assistant-1",
      modelGateway: "nvidia-nim",
      modelPublisher: "meta",
      modelId: "meta/llama-3.1-8b-instruct",
      status: "completed",
      createdAt: atMinute(demoBaseTime, 1),
      startedAt: atMinute(demoBaseTime, 1),
      firstTokenAt: atMinute(demoBaseTime, 2),
      completedAt: atMinute(demoBaseTime, 3),
      latencyMs: 1840,
      timeToFirstTokenMs: 420,
      inputTokens: 18,
      outputTokens: 142,
      totalTokens: 160,
      metadata: {
        inputPreview: "Can you suggest activities for a 20-person engineering offsite?",
        inputRedaction: { applied: false, matchedCategories: [] },
        outputPreview:
          "Mix structured workshops with outdoor time. Start with a roadmap review...",
        outputRedaction: { applied: false, matchedCategories: [] },
      },
    },
    {
      id: "demo-inference-offsite-2",
      conversationId: DEMO_SEED_IDS.conversations.offsite,
      assistantMessageId: "demo-message-offsite-assistant-2",
      modelGateway: "openai",
      modelPublisher: "openai",
      modelId: "gpt-4o-mini",
      status: "completed",
      createdAt: atMinute(demoBaseTime, 10),
      startedAt: atMinute(demoBaseTime, 10),
      firstTokenAt: atMinute(demoBaseTime, 11),
      completedAt: atMinute(demoBaseTime, 12),
      latencyMs: 1560,
      timeToFirstTokenMs: 380,
      inputTokens: 24,
      outputTokens: 96,
      totalTokens: 120,
      metadata: {
        inputPreview: "What should the day-two agenda look like if we want more focus time?",
        outputPreview: "Keep day two lighter: one planning block, one retrospective...",
        outputRedaction: { applied: false, matchedCategories: [] },
      },
    },
    {
      id: "demo-inference-api-failed",
      conversationId: DEMO_SEED_IDS.conversations.api,
      assistantMessageId: null,
      modelGateway: "nvidia-nim",
      modelPublisher: "meta",
      modelId: "meta/llama-3.1-8b-instruct",
      status: "failed",
      createdAt: atMinute(demoBaseTime, 31),
      startedAt: atMinute(demoBaseTime, 31),
      firstTokenAt: atMinute(demoBaseTime, 32),
      completedAt: atMinute(demoBaseTime, 34),
      latencyMs: 2100,
      timeToFirstTokenMs: 610,
      inputTokens: 21,
      outputTokens: null,
      totalTokens: null,
      metadata: {
        inputPreview: "Our integration keeps failing with 429 responses from the model gateway.",
        errorType: "RateLimitError",
        errorPreview: "429 Too Many Requests from upstream model gateway",
        errorRedaction: { applied: false, matchedCategories: [] },
      },
    },
    {
      id: "demo-inference-email-cancelled",
      conversationId: DEMO_SEED_IDS.conversations.email,
      assistantMessageId: "demo-message-email-assistant-partial",
      modelGateway: "anthropic",
      modelPublisher: "anthropic",
      modelId: "claude-3-haiku-20240307",
      status: "cancelled",
      createdAt: atMinute(demoBaseTime, 51),
      startedAt: atMinute(demoBaseTime, 51),
      firstTokenAt: atMinute(demoBaseTime, 52),
      completedAt: atMinute(demoBaseTime, 53),
      latencyMs: 980,
      timeToFirstTokenMs: 290,
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      metadata: {
        inputPreview: "Draft a short customer update about the planned maintenance window.",
        outputPreview: "Subject: Planned maintenance on Saturday",
        outputRedaction: { applied: false, matchedCategories: [] },
      },
    },
  ];

  const inferenceEvents: DemoInferenceEventSpec[] = [];

  for (const inference of inferences) {
    inferenceEvents.push({
      id: `demo-raw-event-${inference.id}-started`,
      eventId: `demo-event-${inference.id}-inference.started`,
      inferenceId: inference.id,
      eventType: "inference.started",
      schemaVersion: 1,
      payload: lifecyclePayload("inference.started", inference, inference.startedAt, {
        inputPreview: (inference.metadata as Record<string, unknown>).inputPreview,
      }),
      occurredAt: inference.startedAt,
    });

    if (inference.firstTokenAt && inference.timeToFirstTokenMs !== null) {
      inferenceEvents.push({
        id: `demo-raw-event-${inference.id}-first-token`,
        eventId: `demo-event-${inference.id}-inference.first_token`,
        inferenceId: inference.id,
        eventType: "inference.first_token",
        schemaVersion: 1,
        payload: lifecyclePayload(
          "inference.first_token",
          inference,
          inference.firstTokenAt,
          { timeToFirstTokenMs: inference.timeToFirstTokenMs },
        ),
        occurredAt: inference.firstTokenAt,
      });
    }

    if (inference.status === "completed" && inference.completedAt) {
      inferenceEvents.push({
        id: `demo-raw-event-${inference.id}-completed`,
        eventId: `demo-event-${inference.id}-inference.completed`,
        inferenceId: inference.id,
        eventType: "inference.completed",
        schemaVersion: 1,
        payload: lifecyclePayload(
          "inference.completed",
          inference,
          inference.completedAt,
          {
            assistantMessageId: inference.assistantMessageId,
            latencyMs: inference.latencyMs,
            inputTokens: inference.inputTokens,
            outputTokens: inference.outputTokens,
            totalTokens: inference.totalTokens,
            outputPreview: (inference.metadata as Record<string, unknown>).outputPreview,
          },
        ),
        occurredAt: inference.completedAt,
      });
    }

    if (inference.status === "failed" && inference.completedAt) {
      inferenceEvents.push({
        id: `demo-raw-event-${inference.id}-failed`,
        eventId: `demo-event-${inference.id}-inference.failed`,
        inferenceId: inference.id,
        eventType: "inference.failed",
        schemaVersion: 1,
        payload: lifecyclePayload(
          "inference.failed",
          inference,
          inference.completedAt,
          {
            errorType: (inference.metadata as Record<string, unknown>).errorType,
            errorPreview: (inference.metadata as Record<string, unknown>).errorPreview,
          },
        ),
        occurredAt: inference.completedAt,
      });
    }

    if (inference.status === "cancelled" && inference.completedAt) {
      inferenceEvents.push({
        id: `demo-raw-event-${inference.id}-cancelled`,
        eventId: `demo-event-${inference.id}-inference.cancelled`,
        inferenceId: inference.id,
        eventType: "inference.cancelled",
        schemaVersion: 1,
        payload: lifecyclePayload(
          "inference.cancelled",
          inference,
          inference.completedAt,
          {
            assistantMessageId: inference.assistantMessageId,
            latencyMs: inference.latencyMs,
            outputPreview: (inference.metadata as Record<string, unknown>).outputPreview,
          },
        ),
        occurredAt: inference.completedAt,
      });
    }
  }

  return {
    visitorId: DEMO_SEED_IDS.visitorId,
    conversations,
    messages,
    inferences,
    inferenceEvents,
  };
}

async function clearDemoSeedData(db: SeedDemoDataDb) {
  const demoConversationIds = Object.values(DEMO_SEED_IDS.conversations);

  await db.inferenceEvent.deleteMany({
    where: {
      inferenceId: {
        startsWith: "demo-inference-",
      },
    },
  });
  await db.inference.deleteMany({
    where: {
      id: {
        startsWith: "demo-inference-",
      },
    },
  });
  await db.message.deleteMany({
    where: {
      id: {
        startsWith: "demo-message-",
      },
    },
  });
  await db.conversation.deleteMany({
    where: {
      id: {
        in: demoConversationIds,
      },
    },
  });
  await db.visitor.deleteMany({
    where: {
      id: DEMO_SEED_IDS.visitorId,
    },
  });
}

export async function seedDemoData(db: SeedDemoDataDb): Promise<SeedDemoDataResult> {
  const spec = getDemoSeedSpecification();

  await clearDemoSeedData(db);

  await db.$transaction(async (tx) => {
    await tx.visitor.create({
      data: {
        id: spec.visitorId,
        createdAt: spec.conversations[0]?.createdAt ?? new Date(),
      },
    });

    for (const conversation of spec.conversations) {
      await tx.conversation.create({
        data: {
          id: conversation.id,
          visitorId: spec.visitorId,
          title: conversation.title,
          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt,
        },
      });
    }

    for (const message of spec.messages) {
      await tx.message.create({
        data: {
          id: message.id,
          conversationId: message.conversationId,
          role: message.role,
          content: message.content,
          createdAt: message.createdAt,
        },
      });
    }

    for (const inference of spec.inferences) {
      await tx.inference.create({
        data: {
          id: inference.id,
          conversationId: inference.conversationId,
          modelGateway: inference.modelGateway,
          modelPublisher: inference.modelPublisher,
          modelId: inference.modelId,
          status: inference.status,
          createdAt: inference.createdAt,
          startedAt: inference.startedAt,
          firstTokenAt: inference.firstTokenAt,
          completedAt: inference.completedAt,
          latencyMs: inference.latencyMs,
          timeToFirstTokenMs: inference.timeToFirstTokenMs,
          inputTokens: inference.inputTokens,
          outputTokens: inference.outputTokens,
          totalTokens: inference.totalTokens,
          metadata: inference.metadata,
          assistantMessageId: inference.assistantMessageId,
        },
      });
    }

    for (const event of spec.inferenceEvents) {
      await tx.inferenceEvent.create({
        data: {
          id: event.id,
          eventId: event.eventId,
          inferenceId: event.inferenceId,
          eventType: event.eventType,
          schemaVersion: event.schemaVersion,
          payload: event.payload,
          occurredAt: event.occurredAt,
        },
      });
    }
  });

  return {
    visitorId: spec.visitorId,
    conversationCount: spec.conversations.length,
    messageCount: spec.messages.length,
    inferenceCount: spec.inferences.length,
    completedCount: spec.inferences.filter((row) => row.status === "completed").length,
    failedCount: spec.inferences.filter((row) => row.status === "failed").length,
    cancelledCount: spec.inferences.filter((row) => row.status === "cancelled").length,
    inferenceEventCount: spec.inferenceEvents.length,
  };
}
