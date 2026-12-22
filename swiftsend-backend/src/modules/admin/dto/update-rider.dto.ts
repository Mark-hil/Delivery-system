import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from "class-validator";

export class UpdateRiderDto {
  @ApiPropertyOptional({ example: "Kwame Mensah" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  fullName?: string;

  @ApiPropertyOptional({ example: "kwame@example.com" })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: "+233241234567" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  phone?: string;

  @ApiPropertyOptional({ enum: ["bike", "car", "van", "truck"] })
  @IsOptional()
  @IsIn(["bike", "car", "van", "truck"])
  vehicleType?: "bike" | "car" | "van" | "truck";

  @ApiPropertyOptional({ example: "GR-9821-24" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  plateNumber?: string;
}
