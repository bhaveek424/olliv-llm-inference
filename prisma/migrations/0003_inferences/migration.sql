-- CreateEnum
CREATE TYPE "InferenceStatus" AS ENUM ('in_progress', 'completed', 'failed');

-- CreateTable
CREATE TABLE "Inference" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "modelGateway" TEXT NOT NULL,
    "modelPublisher" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "status" "InferenceStatus" NOT NULL DEFAULT 'in_progress',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "assistantMessageId" TEXT,

    CONSTRAINT "Inference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Inference_assistantMessageId_key" ON "Inference"("assistantMessageId");

-- CreateIndex
CREATE INDEX "Inference_conversationId_createdAt_idx" ON "Inference"("conversationId", "createdAt");

-- AddForeignKey
ALTER TABLE "Inference" ADD CONSTRAINT "Inference_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inference" ADD CONSTRAINT "Inference_assistantMessageId_fkey" FOREIGN KEY ("assistantMessageId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;
