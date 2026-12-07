-- CreateEnum
CREATE TYPE "WithdrawalStatus" AS ENUM ('Pending', 'Processing', 'Paid', 'Rejected', 'Failed');

-- AlterTable
ALTER TABLE "PlatformSettings" ADD COLUMN     "minWithdrawalAmount" DECIMAL(8,2) NOT NULL DEFAULT 20.00,
ADD COLUMN     "withdrawalFee" DECIMAL(8,2) NOT NULL DEFAULT 1.00;

-- AlterTable
ALTER TABLE "RiderProfile" ADD COLUMN     "payoutAccountName" TEXT,
ADD COLUMN     "payoutAccountNumber" TEXT,
ADD COLUMN     "payoutMethod" TEXT,
ADD COLUMN     "payoutProviderCode" TEXT,
ADD COLUMN     "payoutProviderName" TEXT,
ADD COLUMN     "walletBalance" DECIMAL(12,2) NOT NULL DEFAULT 0.00;

-- CreateTable
CREATE TABLE "RiderWithdrawal" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "fee" DECIMAL(8,2) NOT NULL,
    "netAmount" DECIMAL(10,2) NOT NULL,
    "method" TEXT NOT NULL,
    "providerCode" TEXT NOT NULL,
    "providerName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'Pending',
    "paystackRecipientCode" TEXT,
    "paystackTransferCode" TEXT,
    "failureReason" TEXT,
    "processedById" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiderWithdrawal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RiderWithdrawal_reference_key" ON "RiderWithdrawal"("reference");

-- CreateIndex
CREATE INDEX "RiderWithdrawal_riderId_idx" ON "RiderWithdrawal"("riderId");

-- CreateIndex
CREATE INDEX "RiderWithdrawal_status_idx" ON "RiderWithdrawal"("status");

-- AddForeignKey
ALTER TABLE "RiderWithdrawal" ADD CONSTRAINT "RiderWithdrawal_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "RiderProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
