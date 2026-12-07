import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";

export class RejectWithdrawalDto {
  @ApiPropertyOptional({
    example: "Account name mismatch with registered MoMo wallet",
    description: "Optional reason displayed to the rider and sent via SMS",
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

