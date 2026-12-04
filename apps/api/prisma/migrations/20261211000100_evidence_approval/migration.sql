-- AlterEnum
ALTER TYPE "EvidenceStatus" ADD VALUE 'approved';

-- AlterTable
ALTER TABLE "evidence" ADD COLUMN     "approvedAt" TIMESTAMPTZ(3),
ADD COLUMN     "approvedByName" TEXT;
