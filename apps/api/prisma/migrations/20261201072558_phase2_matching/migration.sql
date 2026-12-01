-- CreateEnum
CREATE TYPE "ReactionAction" AS ENUM ('LIKE', 'PASS', 'SAVE');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('ACTIVE', 'ENDED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('MATCH_CREATED');

-- CreateTable
CREATE TABLE "likes" (
    "id" UUID NOT NULL,
    "actor_owner_id" UUID NOT NULL,
    "actor_pet_id" UUID NOT NULL,
    "target_pet_id" UUID NOT NULL,
    "intent" "PetIntentType" NOT NULL,
    "action" "ReactionAction" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "likes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" UUID NOT NULL,
    "pet_a_id" UUID NOT NULL,
    "pet_b_id" UUID NOT NULL,
    "owner_a_id" UUID NOT NULL,
    "owner_b_id" UUID NOT NULL,
    "intent" "PetIntentType" NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "match_id" UUID NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "likes_actor_owner_id_action_updated_at_idx" ON "likes"("actor_owner_id", "action", "updated_at");

-- CreateIndex
CREATE INDEX "likes_target_pet_id_idx" ON "likes"("target_pet_id");

-- CreateIndex
CREATE UNIQUE INDEX "likes_actor_pet_id_target_pet_id_intent_key" ON "likes"("actor_pet_id", "target_pet_id", "intent");

-- CreateIndex
CREATE INDEX "matches_owner_a_id_status_idx" ON "matches"("owner_a_id", "status");

-- CreateIndex
CREATE INDEX "matches_owner_b_id_status_idx" ON "matches"("owner_b_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "matches_pet_a_id_pet_b_id_intent_key" ON "matches"("pet_a_id", "pet_b_id", "intent");

-- CreateIndex
CREATE INDEX "notifications_owner_id_created_at_idx" ON "notifications"("owner_id", "created_at");

-- AddForeignKey
ALTER TABLE "likes" ADD CONSTRAINT "likes_actor_pet_id_fkey" FOREIGN KEY ("actor_pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "likes" ADD CONSTRAINT "likes_target_pet_id_fkey" FOREIGN KEY ("target_pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_pet_a_id_fkey" FOREIGN KEY ("pet_a_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_pet_b_id_fkey" FOREIGN KEY ("pet_b_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_owner_a_id_fkey" FOREIGN KEY ("owner_a_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_owner_b_id_fkey" FOREIGN KEY ("owner_b_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only social reactions and matches exist until Phase 4 removes these on purpose.
ALTER TABLE "likes" ADD CONSTRAINT "likes_social_only" CHECK ("intent" = 'SOCIAL');
ALTER TABLE "matches" ADD CONSTRAINT "matches_social_only" CHECK ("intent" = 'SOCIAL');
-- One fixed order per pair, so the unique index stops a second match written the other way round.
ALTER TABLE "matches" ADD CONSTRAINT "matches_pet_order" CHECK ("pet_a_id" < "pet_b_id");
