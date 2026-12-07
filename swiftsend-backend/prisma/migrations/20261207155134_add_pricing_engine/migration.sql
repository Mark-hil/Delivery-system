-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_deliveryId_fkey";

-- AlterTable
ALTER TABLE "Delivery" ADD COLUMN     "platformFee" DECIMAL(10,2),
ADD COLUMN     "riderPayout" DECIMAL(10,2),
ADD COLUMN     "surgeMultiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.00;

-- AlterTable
ALTER TABLE "PlatformSettings" ADD COLUMN     "capDistanceKm" DECIMAL(6,2) NOT NULL DEFAULT 50.00,
ADD COLUMN     "peakHours" TEXT NOT NULL DEFAULT '07:00-09:00,17:00-19:00',
ADD COLUMN     "riderCommissionPercent" DECIMAL(5,2) NOT NULL DEFAULT 80.00,
ADD COLUMN     "surgeEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "surgeMultiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.50;

-- CreateTable
CREATE TABLE "VehicleTariff" (
    "vehicleType" "VehicleType" NOT NULL,
    "baseFee" DECIMAL(8,2) NOT NULL,
    "includedKm" DECIMAL(6,2) NOT NULL,
    "perKmRate" DECIMAL(8,2) NOT NULL,
    "minFee" DECIMAL(8,2) NOT NULL,
    "maxFee" DECIMAL(8,2) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleTariff_pkey" PRIMARY KEY ("vehicleType")
);

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "Delivery"("id") ON DELETE SET NULL ON UPDATE CASCADE;
