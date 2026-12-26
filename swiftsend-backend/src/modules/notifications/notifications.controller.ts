import { Body, Controller, Delete, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import type { CurrentUserPayload } from "../auth/decorators/current-user.decorator.js";
import { NotificationsService } from "./notifications.service.js";
import { RegisterDeviceDto } from "./dto/register-device.dto.js";

@ApiTags("Push Notifications")
@Controller("notifications")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth("access-token")
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post("device-token")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Register an FCM/APNs push notification token for the signed-in user" })
  @ApiResponse({ status: 200, description: "Device token registered" })
  async registerDeviceToken(
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: RegisterDeviceDto
  ) {
    return this.notificationsService.registerDeviceToken(user.userId, dto.token, dto.platform);
  }

  @Delete("device-token")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Unregister an FCM/APNs device token on logout" })
  @ApiResponse({ status: 200, description: "Device token removed" })
  async removeDeviceToken(
    @CurrentUser() user: CurrentUserPayload,
    @Body() body: { token?: string }
  ) {
    if (!body?.token) return { success: true };
    return this.notificationsService.removeDeviceToken(user.userId, body.token);
  }
}

