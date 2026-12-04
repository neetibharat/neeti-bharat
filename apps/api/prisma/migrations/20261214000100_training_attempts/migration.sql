-- CreateTable
CREATE TABLE "training_attempts" (
    "organizationId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "trainingId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "personId" TEXT,
    "slidesSeen" INTEGER NOT NULL DEFAULT 0,
    "slidesTotal" INTEGER NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMPTZ(3),
    "score" INTEGER,
    "total" INTEGER,
    "passed" BOOLEAN,
    "answers" JSONB,

    CONSTRAINT "training_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "training_attempts_trainingId_email_idx" ON "training_attempts"("trainingId", "email");

-- CreateIndex
CREATE INDEX "training_attempts_trainingId_startedAt_idx" ON "training_attempts"("trainingId", "startedAt");

-- AddForeignKey
ALTER TABLE "training_attempts" ADD CONSTRAINT "training_attempts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_attempts" ADD CONSTRAINT "training_attempts_trainingId_fkey" FOREIGN KEY ("trainingId") REFERENCES "trainings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

