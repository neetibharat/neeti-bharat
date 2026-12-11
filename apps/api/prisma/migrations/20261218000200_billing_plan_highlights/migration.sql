-- The plan cards list what a plan unlocks from its features, so the highlights say only what the features do not.
UPDATE "billing_plans" SET "highlights" = ARRAY['DPDP framework', 'Policies, people and evidence', 'Data principal requests', 'Email support'] WHERE "key" = 'starter';
UPDATE "billing_plans" SET "highlights" = ARRAY['Everything in Starter', 'Priority support'] WHERE "key" = 'growth';
UPDATE "billing_plans" SET "highlights" = ARRAY['Everything in Growth', 'Onboarding call'] WHERE "key" = 'scale';
