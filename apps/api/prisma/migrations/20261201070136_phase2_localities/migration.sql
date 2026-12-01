-- ADR-015: owners choose a locality instead of typing country, region and area.
-- The old free text cannot be matched to localities, so it is discarded. No production data existed.

-- AlterTable
ALTER TABLE "owner_profiles" DROP COLUMN "city_or_area",
DROP COLUMN "country_code",
DROP COLUMN "region",
ADD COLUMN     "locality_id" UUID;

-- CreateTable
CREATE TABLE "localities" (
    "id" UUID NOT NULL,
    "country_code" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_city_wide" BOOLEAN NOT NULL DEFAULT false,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL,
    "source_ref" TEXT,
    "source_date" DATE,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "localities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "location_changes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "location_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "localities_country_code_city_name_key" ON "localities"("country_code", "city", "name");

-- CreateIndex
CREATE INDEX "location_changes_user_id_created_at_idx" ON "location_changes"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "owner_profiles_locality_id_idx" ON "owner_profiles"("locality_id");

-- AddForeignKey
ALTER TABLE "owner_profiles" ADD CONSTRAINT "owner_profiles_locality_id_fkey" FOREIGN KEY ("locality_id") REFERENCES "localities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_changes" ADD CONSTRAINT "location_changes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
