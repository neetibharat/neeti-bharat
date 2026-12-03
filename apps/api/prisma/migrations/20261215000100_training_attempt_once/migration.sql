-- An email takes a course once. Where an email already has several runs, the one that was sent is kept, or else the newest.
DELETE FROM "training_attempts"
WHERE "id" IN (
  SELECT "id" FROM (
    SELECT "id", row_number() OVER (
      PARTITION BY "trainingId", "email"
      ORDER BY ("submittedAt" IS NULL), "submittedAt" DESC, "startedAt" DESC, "id" DESC
    ) AS "rank"
    FROM "training_attempts"
  ) AS "ranked"
  WHERE "rank" > 1
);

-- DropIndex
DROP INDEX "training_attempts_trainingId_email_idx";

-- CreateIndex
CREATE UNIQUE INDEX "training_attempts_trainingId_email_key" ON "training_attempts"("trainingId", "email");
