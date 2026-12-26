<<<<<<< HEAD
import { Body, Controller, HttpCode, HttpStatus, Patch, Post, UseGuards } from "@nestjs/common";
=======
import { Body, Controller, Delete, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
>>>>>>> 804c956 (feat: integrate native push notifications and account deletion functionality)
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service.js";
import { JwtAuthGuard } from "./guards/jwt-auth.guard.js";
import { CurrentUser } from "./decorators/current-user.decorator.js";
import type { CurrentUserPayload } from "./decorators/current-user.decorator.js";
import { LoginDto } from "./dto/login.dto.js";
import { CustomerRegisterDto } from "./dto/customer-register.dto.js";
import { RiderRegisterDto } from "./dto/rider-register.dto.js";
import { RequestOtpDto, VerifyOtpDto } from "./dto/otp.dto.js";
import { RefreshTokenDto, ResetPasswordDto } from "./dto/password-reset.dto.js";
import { UpdateProfilePhotoDto } from "./dto/update-profile-photo.dto.js";
import { JwtAuthGuard } from "./guards/jwt-auth.guard.js";
import { CurrentUser } from "./decorators/current-user.decorator.js";
import type { CurrentUserPayload } from "./decorators/current-user.decorator.js";

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: "Unified Login for Customer, Rider, and Admin",
    description:
      "Checks credentials against all account types and returns the matching role and user object.",
  })
  @ApiResponse({ status: 200, description: "Login successful" })
  @ApiResponse({ status: 401, description: "Invalid credentials or account suspended" })
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post("customer/register")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: "Register a new Customer (Rate-limited to 5 req/min)" })
  @ApiResponse({ status: 201, description: "Customer registered successfully" })
  @ApiResponse({ status: 409, description: "Email or phone already taken" })
  async customerRegister(@Body() dto: CustomerRegisterDto) {
    return this.authService.customerRegister(dto);
  }

  @Post("rider/register")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: "Register a new Rider with compliance documents and live selfie photo (Rate-limited to 5 req/min)",
  })
  @ApiResponse({ status: 201, description: "Rider registered successfully" })
  @ApiResponse({ status: 409, description: "Email or phone already taken" })
  async riderRegister(@Body() dto: RiderRegisterDto) {
    return this.authService.riderRegister(dto);
  }

  @Post("otp/request")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({ summary: "Request a 4-digit OTP code" })
  @ApiResponse({ status: 200, description: "OTP generated and stored in Redis" })
  async requestOtp(@Body() dto: RequestOtpDto) {
    return this.authService.requestOtp(dto);
  }

  @Post("otp/verify")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: "Verify a 4-digit OTP code against Redis" })
  @ApiResponse({ status: 200, description: "Verification outcome" })
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  @Post("password-reset")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: "Reset password with verified OTP" })
  @ApiResponse({ status: 200, description: "Password reset successful" })
  @ApiResponse({ status: 400, description: "Invalid or expired OTP code" })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: "Refresh access and refresh JWT tokens" })
  @ApiResponse({ status: 200, description: "Tokens refreshed" })
  @ApiResponse({ status: 401, description: "Invalid refresh token" })
  async refreshTokens(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshTokens(dto.refreshToken);
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke refresh token and log out session" })
  @ApiResponse({ status: 200, description: "Logged out successfully" })
  async logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

<<<<<<< HEAD
  @Patch("profile/photo")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("access-token")
  @ApiOperation({ summary: "Update the signed-in account's profile photo" })
  @ApiResponse({ status: 200, description: "Profile photo updated" })
  async updateProfilePhoto(
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: UpdateProfilePhotoDto
  ) {
    return this.authService.updateProfilePhoto(user.userId, dto.profilePhotoUrl);
=======
  @Delete("account")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("access-token")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Delete or anonymize the currently authenticated user's account",
    description:
      "Required for Apple App Store (5.1.1v) and Google Play User Data compliance. Rejects deletion while active deliveries or pending rider payouts exist.",
  })
  @ApiResponse({ status: 200, description: "Account deleted successfully" })
  @ApiResponse({ status: 400, description: "Active delivery or pending payout blocks deletion" })
  async deleteAccount(@CurrentUser() user: CurrentUserPayload) {
    return this.authService.deleteAccount(user.userId);
>>>>>>> 804c956 (feat: integrate native push notifications and account deletion functionality)
  }
}
