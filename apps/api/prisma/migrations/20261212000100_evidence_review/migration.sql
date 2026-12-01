-- AlterTable
ALTER TABLE "evidence" ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMPTZ(3),
ADD COLUMN     "reviewedByName" TEXT;
