-- AlterTable
ALTER TABLE "billing_plans" ADD COLUMN     "organizationLimit" INTEGER;

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "subscriptionId" TEXT;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The subscription an organisation had is now kept on the organisation. One that had several keeps the newest.
UPDATE "organizations" o SET "subscriptionId" = latest."id"
FROM (
  SELECT DISTINCT ON ("organizationId") "id", "organizationId"
  FROM "subscriptions" WHERE "organizationId" IS NOT NULL
  ORDER BY "organizationId", "createdAt" DESC
) latest
WHERE latest."organizationId" = o."id";

-- DropForeignKey
ALTER TABLE "subscriptions" DROP CONSTRAINT "subscriptions_organizationId_fkey";

-- DropIndex
DROP INDEX "subscriptions_organizationId_idx";

-- AlterTable
ALTER TABLE "subscriptions" DROP COLUMN "organizationId";

-- How many organisations one subscription pays for.
UPDATE "billing_plans" SET "organizationLimit" = 1 WHERE "key" = 'starter';
UPDATE "billing_plans" SET "organizationLimit" = 3 WHERE "key" = 'growth';
UPDATE "billing_plans" SET "organizationLimit" = 6 WHERE "key" = 'scale';
