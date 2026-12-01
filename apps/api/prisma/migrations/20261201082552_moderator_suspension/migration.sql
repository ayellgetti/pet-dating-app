-- CreateEnum
CREATE TYPE "AccountAction" AS ENUM ('SUSPENDED', 'RESTORED');

-- AlterTable
ALTER TABLE "report_actions" ADD COLUMN     "account_action" "AccountAction";
