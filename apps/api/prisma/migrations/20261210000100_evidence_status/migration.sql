-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('draft', 'final');

-- AlterTable
ALTER TABLE "evidence" ADD COLUMN     "status" "EvidenceStatus" NOT NULL DEFAULT 'final';
