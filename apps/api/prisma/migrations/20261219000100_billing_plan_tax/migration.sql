-- AlterTable
ALTER TABLE "billing_plans" ADD COLUMN     "taxPercent" INTEGER NOT NULL DEFAULT 18;


-- A plan that costs nothing has no tax to add.
UPDATE "billing_plans" SET "taxPercent" = 0 WHERE "amountMinor" = 0;
