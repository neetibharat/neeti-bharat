-- AlterTable
ALTER TABLE "trainings" ADD COLUMN     "intro" TEXT,
ADD COLUMN     "passMark" INTEGER NOT NULL DEFAULT 80,
ADD COLUMN     "shareOn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shareToken" TEXT;

-- CreateTable
CREATE TABLE "training_slides" (
    "organizationId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "trainingId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "fileKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_slides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_questions" (
    "organizationId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "trainingId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "training_questions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "training_slides_trainingId_position_idx" ON "training_slides"("trainingId", "position");

-- CreateIndex
CREATE INDEX "training_questions_trainingId_position_idx" ON "training_questions"("trainingId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "trainings_shareToken_key" ON "trainings"("shareToken");

-- AddForeignKey
ALTER TABLE "training_slides" ADD CONSTRAINT "training_slides_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_slides" ADD CONSTRAINT "training_slides_trainingId_fkey" FOREIGN KEY ("trainingId") REFERENCES "trainings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_questions" ADD CONSTRAINT "training_questions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_questions" ADD CONSTRAINT "training_questions_trainingId_fkey" FOREIGN KEY ("trainingId") REFERENCES "trainings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

