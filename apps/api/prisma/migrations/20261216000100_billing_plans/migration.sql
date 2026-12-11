
-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('incomplete', 'trialing', 'active', 'past_due', 'halted', 'cancelled', 'ended');

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('monthly', 'yearly');

-- CreateTable
CREATE TABLE "billing_plans" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "interval" "BillingInterval" NOT NULL DEFAULT 'monthly',
    "trialDays" INTEGER NOT NULL DEFAULT 0,
    "seatLimit" INTEGER,
    "highlights" TEXT[],
    "listed" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "providerPlanId" TEXT,
    "providerPlanFor" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "planId" TEXT NOT NULL,
    "buyerEmail" TEXT NOT NULL,
    "buyerName" TEXT NOT NULL,
    "company" TEXT,
    "gstin" TEXT,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'incomplete',
    "provider" TEXT,
    "providerSubscriptionId" TEXT,
    "trialEndsAt" TIMESTAMPTZ(3),
    "currentPeriodEnd" TIMESTAMPTZ(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "lastEventAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "billing_plans_key_key" ON "billing_plans"("key");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_providerSubscriptionId_key" ON "subscriptions"("providerSubscriptionId");

-- CreateIndex
CREATE INDEX "subscriptions_buyerEmail_idx" ON "subscriptions"("buyerEmail");

-- CreateIndex
CREATE INDEX "subscriptions_organizationId_idx" ON "subscriptions"("organizationId");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_planId_fkey" FOREIGN KEY ("planId") REFERENCES "billing_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- The plans on sale at launch. They are data: change a row to change a price or a limit.
INSERT INTO "billing_plans" ("id", "key", "name", "amountMinor", "interval", "seatLimit", "highlights", "listed", "sortOrder", "updatedAt") VALUES
  (gen_random_uuid()::text, 'starter', 'Starter', 249900, 'monthly', 5,
    ARRAY['DPDP framework', 'Policies, people and evidence', 'Data principal requests', 'Email support'], true, 10, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'growth', 'Growth', 599900, 'monthly', 25,
    ARRAY['Everything in Starter', 'All frameworks', 'Breach workflow', 'API keys', 'Priority support'], true, 20, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'scale', 'Scale', 1199900, 'monthly', 100,
    ARRAY['Everything in Growth', 'Microsoft and Google sign-in', 'Audit log export', 'Onboarding call'], true, 30, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'internal', 'Internal', 0, 'monthly', NULL,
    ARRAY['Everything, unlimited'], false, 90, CURRENT_TIMESTAMP);

-- Every organisation that exists now keeps working: it goes on the internal plan, which never lapses.
INSERT INTO "subscriptions" ("id", "organizationId", "planId", "buyerEmail", "buyerName", "status", "updatedAt")
SELECT gen_random_uuid()::text, o."id", (SELECT "id" FROM "billing_plans" WHERE "key" = 'internal'),
       lower(u."email"), u."name", 'active', CURRENT_TIMESTAMP
FROM "organizations" o
JOIN LATERAL (
  SELECT m."userId" FROM "memberships" m WHERE m."organizationId" = o."id" ORDER BY (m."role" = 'admin') DESC, m."createdAt" ASC LIMIT 1
) first_member ON true
JOIN "users" u ON u."id" = first_member."userId";
