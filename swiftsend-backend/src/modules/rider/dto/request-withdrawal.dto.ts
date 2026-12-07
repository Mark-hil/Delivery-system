import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsNotEmpty, IsNumber, IsString, Matches, MaxLength, Min } from "class-validator";

export class RequestWithdrawalDto {
  @ApiProperty({ example: 50.0, description: "Gross withdrawal amount in GHS (min 20.00)" })
  @IsNumber()
  @Min(1)
  amount!: number;

  @ApiProperty({ example: "mobile_money", enum: ["mobile_money", "bank"] })
  @IsString()
  @IsIn(["mobile_money", "bank"])
  method!: "mobile_money" | "bank";

  @ApiProperty({ example: "MTN", description: "Paystack bank/MoMo code (MTN, VOD, ATL, or GHIPSS code)" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(24)
  providerCode!: string;

  @ApiProperty({ example: "MTN Mobile Money" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  providerName!: string;

  @ApiProperty({ example: "0204451198", description: "Ghana MoMo number or bank account number" })
  @IsString()
  @Matches(/^[0-9+\s-]{8,22}$/, {
    message: "Account or Mobile Money number must contain 8 to 20 digits",
  })
  accountNumber!: string;

  @ApiProperty({ example: "Kwame Mensah", description: "Registered account holder name" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  accountName!: string;
}

