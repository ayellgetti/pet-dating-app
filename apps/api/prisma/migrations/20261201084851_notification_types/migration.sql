-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'MESSAGE_RECEIVED';
ALTER TYPE "NotificationType" ADD VALUE 'MEETUP_PROPOSED';
ALTER TYPE "NotificationType" ADD VALUE 'MEETUP_ACCEPTED';
ALTER TYPE "NotificationType" ADD VALUE 'MEETUP_DECLINED';
ALTER TYPE "NotificationType" ADD VALUE 'MEETUP_RESCHEDULED';
ALTER TYPE "NotificationType" ADD VALUE 'MEETUP_CANCELLED';
