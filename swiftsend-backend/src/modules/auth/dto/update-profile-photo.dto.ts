import { ApiProperty } from "@nestjs/swagger";
import { IsUrl } from "class-validator";

export class UpdateProfilePhotoDto {
  @ApiProperty({ description: "Public URL of the uploaded account profile photo" })
  @IsUrl({ require_protocol: true, protocols: ["http", "https"] })
  profilePhotoUrl: string;
}
