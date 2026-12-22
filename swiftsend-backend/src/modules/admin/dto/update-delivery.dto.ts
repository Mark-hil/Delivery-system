import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString } from "class-validator";

export class UpdateDeliveryDto {
  @ApiProperty({
    required: false,
    enum: [
      "searching",
      "accepted",
      "arriving",
      "pickedUp",
      "inTransit",
      "delivered",
      "cancelled",
    ],
  })
  @IsOptional()
  @IsIn([
    "searching",
    "accepted",
    "arriving",
    "pickedUp",
    "inTransit",
    "delivered",
    "cancelled",
  ])
  status?:
    | "searching"
    | "accepted"
    | "arriving"
    | "pickedUp"
    | "inTransit"
    | "delivered"
    | "cancelled";

  @ApiProperty({ required: false, nullable: true, description: "Rider profile ID to assign, or null to unassign" })
  @IsOptional()
  @IsString()
  riderId?: string | null;
}
