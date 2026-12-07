import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsNumber, IsOptional, IsString, Max, Min } from "class-validator";

export class UpdateLocationDto {
  @ApiProperty({ example: 5.556, description: "Rider latitude (-90 to 90)" })
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat: number;

  @ApiProperty({ example: -0.1826, description: "Rider longitude (-180 to 180)" })
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng: number;

  @ApiPropertyOptional({ description: "Active delivery ID to broadcast live rider coordinates to" })
  @IsOptional()
  @IsString()
  deliveryId?: string;
}

