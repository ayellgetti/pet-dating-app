-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ConsentType" ADD VALUE 'MARKETING';
ALTER TYPE "ConsentType" ADD VALUE 'PUBLIC_PROFILE';
ALTER TYPE "ConsentType" ADD VALUE 'PUBLIC_LOCATION';

-- AlterTable
ALTER TABLE "consents" ADD COLUMN     "granted" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "owner_profiles" ADD COLUMN     "bio" TEXT,
ADD COLUMN     "city_or_area" TEXT,
ADD COLUMN     "country_code" TEXT,
ADD COLUMN     "marketing_emails" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "notify_matches" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_meetups" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_messages" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "profile_visible" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "region" TEXT,
ADD COLUMN     "show_location" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "deletion_requested_at" TIMESTAMP(3);
