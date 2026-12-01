-- AlterTable
ALTER TABLE "email_outbox" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "next_attempt_at" TIMESTAMP(3),
ADD COLUMN     "sent_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "email_outbox_next_attempt_at_idx" ON "email_outbox"("next_attempt_at");
