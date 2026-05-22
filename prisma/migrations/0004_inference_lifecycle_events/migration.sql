-- AlterTable
ALTER TABLE "Inference" ADD COLUMN     "startedAt" TIMESTAMP(3),
ADD COLUMN     "firstTokenAt" TIMESTAMP(3),
ADD COLUMN     "latencyMs" INTEGER,
ADD COLUMN     "timeToFirstTokenMs" INTEGER,
ADD COLUMN     "inputTokens" INTEGER,
ADD COLUMN     "outputTokens" INTEGER,
ADD COLUMN     "totalTokens" INTEGER,
ADD COLUMN     "metadata" JSONB;

-- CreateTable
CREATE TABLE "InferenceEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "inferenceId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "schemaVersion" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InferenceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InferenceEvent_eventId_key" ON "InferenceEvent"("eventId");

-- CreateIndex
CREATE INDEX "InferenceEvent_inferenceId_occurredAt_idx" ON "InferenceEvent"("inferenceId", "occurredAt");

-- AddForeignKey
ALTER TABLE "InferenceEvent" ADD CONSTRAINT "InferenceEvent_inferenceId_fkey" FOREIGN KEY ("inferenceId") REFERENCES "Inference"("id") ON DELETE CASCADE ON UPDATE CASCADE;
