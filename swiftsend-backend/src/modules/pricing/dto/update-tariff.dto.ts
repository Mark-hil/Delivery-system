import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsNumber, IsOptional, Min } from "class-validator";

export class UpdateTariffDto {
  @ApiPropertyOptional({ example: 15.0, description: "Base delivery fee covering the first includedKm" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseFee?: number;

  @ApiPropertyOptional({ example: 3.0, description: "Kilometers included in the base fee" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  includedKm?: number;

  @ApiPropertyOptional({ example: 2.5, description: "Rate per km beyond includedKm" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  perKmRate?: number;

  @ApiPropertyOptional({ example: 15.0, description: "Minimum delivery fee floor" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minFee?: number;

  @ApiPropertyOptional({ example: 60.0, description: "Maximum delivery fee cap for intra-city trips" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxFee?: number;
}

