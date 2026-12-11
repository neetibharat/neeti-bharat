-- AlterTable
ALTER TABLE "billing_plans" ADD COLUMN     "includesPlanKey" TEXT;

-- Each plan says which plan it builds on, so the cards can say "everything in …" with that plan's current name.
UPDATE "billing_plans" SET "includesPlanKey" = 'starter' WHERE "key" = 'growth';
UPDATE "billing_plans" SET "includesPlanKey" = 'growth' WHERE "key" = 'scale';
UPDATE "billing_plans" SET "highlights" = array_remove("highlights", 'Everything in Starter') WHERE "key" = 'growth';
UPDATE "billing_plans" SET "highlights" = array_remove("highlights", 'Everything in Growth') WHERE "key" = 'scale';
