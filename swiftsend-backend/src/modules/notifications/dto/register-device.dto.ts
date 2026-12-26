import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsNotEmpty, IsString, MaxLength } from "class-validator";

export class RegisterDeviceDto {
  @ApiProperty({ description: "FCM or APNs device registration token" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  token!: string;

  @ApiProperty({ enum: ["ios", "android", "web"], example: "android" })
  @IsString()
  @IsIn(["ios", "android", "web"])
  platform!: "ios" | "android" | "web";
}

