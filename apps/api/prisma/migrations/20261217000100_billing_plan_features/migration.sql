-- AlterTable
ALTER TABLE "billing_plans" ADD COLUMN     "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "storageLimitMb" INTEGER;


-- What each plan unlocks, and how much proof storage it allows.
UPDATE "billing_plans" SET "storageLimitMb" = 2048 WHERE "key" = 'starter';
UPDATE "billing_plans" SET "storageLimitMb" = 20480, "features" = ARRAY['api_keys', 'breach_workflow'],
  "highlights" = array_remove("highlights", 'All frameworks') WHERE "key" = 'growth';
UPDATE "billing_plans" SET "storageLimitMb" = 102400, "features" = ARRAY['api_keys', 'breach_workflow', 'audit_export'],
  "highlights" = array_remove("highlights", 'Microsoft and Google sign-in') WHERE "key" = 'scale';
UPDATE "billing_plans" SET "features" = ARRAY['api_keys', 'breach_workflow', 'audit_export'] WHERE "key" = 'internal';
