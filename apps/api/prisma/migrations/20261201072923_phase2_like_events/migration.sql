-- DropIndex
DROP INDEX "likes_actor_owner_id_action_updated_at_idx";

-- CreateTable
CREATE TABLE "like_events" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "like_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "like_events_owner_id_created_at_idx" ON "like_events"("owner_id", "created_at");

-- AddForeignKey
ALTER TABLE "like_events" ADD CONSTRAINT "like_events_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
