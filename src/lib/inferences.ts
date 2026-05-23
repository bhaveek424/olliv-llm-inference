import type { PrismaClient } from "@prisma/client";

export async function startInference(
  db: Pick<PrismaClient, "inference">,
  input: {
    conversationId: string;
    modelGateway: string;
    modelPublisher: string;
    modelId: string;
  },
) {
  return db.inference.create({
    data: {
      conversationId: input.conversationId,
      modelGateway: input.modelGateway,
      modelPublisher: input.modelPublisher,
      modelId: input.modelId,
      status: "in_progress",
    },
    select: { id: true },
  });
}

export async function completeInference(
  db: Pick<PrismaClient, "inference">,
  input: {
    inferenceId: string;
    assistantMessageId: string;
    completedAt: Date;
  },
) {
  await db.inference.update({
    where: { id: input.inferenceId },
    data: {
      status: "completed",
      assistantMessageId: input.assistantMessageId,
      completedAt: input.completedAt,
    },
  });
}

export async function failInference(
  db: Pick<PrismaClient, "inference">,
  input: {
    inferenceId: string;
    failedAt?: Date;
  },
) {
  await db.inference.updateMany({
    where: { id: input.inferenceId },
    data: {
      status: "failed",
      completedAt: input.failedAt ?? new Date(),
    },
  });
}
