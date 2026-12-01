-- CreateEnum
CREATE TYPE "BreedStatus" AS ENUM ('KNOWN', 'MIXED', 'UNKNOWN', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "PetSex" AS ENUM ('FEMALE', 'MALE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "AgeBand" AS ENUM ('BABY', 'YOUNG', 'ADULT', 'SENIOR');

-- CreateEnum
CREATE TYPE "SizeClass" AS ENUM ('SMALL', 'MEDIUM', 'LARGE');

-- CreateEnum
CREATE TYPE "ActivityLevel" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- CreateEnum
CREATE TYPE "PetStatus" AS ENUM ('ACTIVE', 'PAUSED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "PetIntentType" AS ENUM ('SOCIAL', 'BREEDING');

-- CreateEnum
CREATE TYPE "EligibilityStatus" AS ENUM ('REVIEW_REQUIRED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('AVATAR', 'PET_PHOTO');

-- CreateEnum
CREATE TYPE "ModerationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "pets" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "species" TEXT NOT NULL,
    "breed_status" "BreedStatus" NOT NULL DEFAULT 'UNKNOWN',
    "breed" TEXT,
    "sex" "PetSex",
    "age_band" "AgeBand",
    "date_of_birth" DATE,
    "size_class" "SizeClass",
    "activity_level" "ActivityLevel",
    "temperament" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "bio" TEXT,
    "status" "PetStatus" NOT NULL DEFAULT 'HIDDEN',
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pet_intents" (
    "id" UUID NOT NULL,
    "pet_id" UUID NOT NULL,
    "intent" "PetIntentType" NOT NULL,
    "discovery_enabled" BOOLEAN NOT NULL DEFAULT false,
    "eligibility_status" "EligibilityStatus",
    "notice_version" TEXT,
    "owner_consent_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pet_intents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "pet_id" UUID,
    "kind" "MediaKind" NOT NULL,
    "moderation_status" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pets_owner_id_idx" ON "pets"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "pet_intents_pet_id_intent_key" ON "pet_intents"("pet_id", "intent");

-- CreateIndex
CREATE INDEX "media_owner_id_kind_idx" ON "media"("owner_id", "kind");

-- CreateIndex
CREATE INDEX "media_pet_id_idx" ON "media"("pet_id");

-- AddForeignKey
ALTER TABLE "pets" ADD CONSTRAINT "pets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pet_intents" ADD CONSTRAINT "pet_intents_pet_id_fkey" FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media" ADD CONSTRAINT "media_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media" ADD CONSTRAINT "media_pet_id_fkey" FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Breeding profiles cannot be discoverable until Phase 4 removes this on purpose.
ALTER TABLE "pet_intents" ADD CONSTRAINT "pet_intents_breeding_not_discoverable" CHECK ("intent" <> 'BREEDING' OR "discovery_enabled" = false);
