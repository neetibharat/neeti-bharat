-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "replacesId" TEXT;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_replacesId_fkey" FOREIGN KEY ("replacesId") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

