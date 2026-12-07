import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsNumber, IsOptional, IsString, Matches, Max, Min } from "class-validator";

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 15.0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseFee?: number;

  @ApiPropertyOptional({ example: 3.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  perKmRate?: number;

  @ApiPropertyOptional({ example: 2.0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  serviceFee?: number;

  @ApiPropertyOptional({ example: 80.0, description: "Percentage of delivery fee paid to rider (0-100)" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  riderCommissionPercent?: number;

  @ApiPropertyOptional({ example: 20.0, description: "Minimum rider withdrawal amount in GHS" })
  @IsOptional()
  @IsNumber()
  @Min(1)
  minWithdrawalAmount?: number;

  @ApiPropertyOptional({ example: 1.0, description: "Flat transfer fee deducted from rider withdrawal in GHS" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  withdrawalFee?: number;

  @ApiPropertyOptional({ example: 50.0, description: "Distance in km up to which max vehicle cap applies" })
  @IsOptional()
  @IsNumber()
  @Min(1)
  capDistanceKm?: number;

  @ApiPropertyOptional({ example: false, description: "Enable peak-hour / rain surge multiplier" })
  @IsOptional()
  @IsBoolean()
  surgeEnabled?: boolean;

  @ApiPropertyOptional({ example: 1.5, description: "Surge multiplier (1.0 - 3.0)" })
  @IsOptional()
  @IsNumber()
  @Min(1.0)
  @Max(3.0)
  surgeMultiplier?: number;

  @ApiPropertyOptional({ example: "07:00-09:00,17:00-19:00", description: "Comma-separated HH:MM-HH:MM peak windows" })
  @IsOptional()
  @IsString()
  @Matches(/^(\s*\d{2}:\d{2}-\d{2}:\d{2}\s*(,\s*\d{2}:\d{2}-\d{2}:\d{2}\s*)*)?$/, {
    message: "peakHours must be comma-separated HH:MM-HH:MM windows (e.g. 07:00-09:00,17:00-19:00)",
  })
  peakHours?: string;

  @ApiPropertyOptional({ example: "Greater Accra, Kumasi, Takoradi" })
  @IsOptional()
  @IsString()
  activeRegions?: string;

  @ApiPropertyOptional({ example: 25.0 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  coverageRadiusKm?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  pushEnabled?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  smsEnabled?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  maintenanceMode?: boolean;

  @ApiPropertyOptional({ example: "1.0.0" })
  @IsOptional()
  @IsString()
  appVersion?: string;

  @ApiPropertyOptional({ example: "Get 20% off your next 3 deliveries" })
  @IsOptional()
  @IsString()
  promoTitle?: string;

  @ApiPropertyOptional({ example: "Use code SWIFT20 at checkout" })
  @IsOptional()
  @IsString()
  promoSubtitle?: string;

  @ApiPropertyOptional({ example: "20% OFF" })
  @IsOptional()
  @IsString()
  promoPercentLabel?: string;
}
