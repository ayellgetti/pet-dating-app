-- CreateEnum
CREATE TYPE "MeetupStatus" AS ENUM ('PROPOSED', 'CONFIRMED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PlaceType" AS ENUM ('PUBLIC_PARK', 'DOG_PARK', 'OPEN_GROUND', 'PET_FRIENDLY_CAFE', 'PET_STORE');

-- CreateEnum
CREATE TYPE "MeetupAction" AS ENUM ('PROPOSED', 'ACCEPTED', 'DECLINED', 'RESCHEDULED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MeetupOutcome" AS ENUM ('MET', 'OTHER_DID_NOT_SHOW', 'DID_NOT_HAPPEN');

-- CreateTable
CREATE TABLE "meetups" (
    "id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "proposed_by_owner_id" UUID NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "locality_id" UUID NOT NULL,
    "place_type" "PlaceType" NOT NULL,
    "status" "MeetupStatus" NOT NULL DEFAULT 'PROPOSED',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meetups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meetup_events" (
    "id" UUID NOT NULL,
    "meetup_id" UUID NOT NULL,
    "actor_id" UUID,
    "action" "MeetupAction" NOT NULL,
    "version" INTEGER NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "locality_id" UUID NOT NULL,
    "place_type" "PlaceType" NOT NULL,
    "safety_version" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meetup_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meetup_feedback" (
    "meetup_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "outcome" "MeetupOutcome" NOT NULL,
    "felt_safe" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meetup_feedback_pkey" PRIMARY KEY ("meetup_id","owner_id")
);

-- CreateIndex
CREATE INDEX "meetups_match_id_status_idx" ON "meetups"("match_id", "status");

-- CreateIndex
CREATE INDEX "meetups_starts_at_idx" ON "meetups"("starts_at");

-- CreateIndex
CREATE INDEX "meetup_events_meetup_id_idx" ON "meetup_events"("meetup_id");

-- AddForeignKey
ALTER TABLE "meetups" ADD CONSTRAINT "meetups_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetups" ADD CONSTRAINT "meetups_locality_id_fkey" FOREIGN KEY ("locality_id") REFERENCES "localities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetup_events" ADD CONSTRAINT "meetup_events_meetup_id_fkey" FOREIGN KEY ("meetup_id") REFERENCES "meetups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetup_feedback" ADD CONSTRAINT "meetup_feedback_meetup_id_fkey" FOREIGN KEY ("meetup_id") REFERENCES "meetups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
