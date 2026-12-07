import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { VehicleType } from "@prisma/client";
import { PricingService } from "./pricing.service.js";
import { UpdateTariffDto } from "./dto/update-tariff.dto.js";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard.js";
import { RolesGuard } from "../auth/guards/roles.guard.js";
import { Roles } from "../auth/decorators/roles.decorator.js";

const VALID_VEHICLES: VehicleType[] = ["bike", "car", "van", "truck"];

@ApiTags("Pricing")
@Controller()
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Get("pricing/tariffs")
  @ApiOperation({ summary: "Get public per-vehicle delivery tariffs" })
  @ApiResponse({ status: 200, description: "List of vehicle tariffs" })
  async getTariffs() {
    return this.pricingService.getTariffs();
  }

  @Patch("admin/pricing/tariffs/:vehicleType")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  @ApiBearerAuth("access-token")
  @ApiOperation({ summary: "Update delivery tariff for a vehicle type (Admin only)" })
  @ApiResponse({ status: 200, description: "Updated vehicle tariff" })
  async updateTariff(
    @Param("vehicleType") vehicleType: string,
    @Body() dto: UpdateTariffDto
  ) {
    if (!VALID_VEHICLES.includes(vehicleType as VehicleType)) {
      throw new BadRequestException(
        `Invalid vehicleType '${vehicleType}'. Must be one of: ${VALID_VEHICLES.join(", ")}`
      );
    }
    return this.pricingService.updateTariff(vehicleType as VehicleType, dto);
  }
}

