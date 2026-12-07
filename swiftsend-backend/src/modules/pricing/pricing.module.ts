import { Module } from "@nestjs/common";
import { PricingService } from "./pricing.service.js";
import { PricingController } from "./pricing.controller.js";
import { SettingsModule } from "../settings/settings.module.js";

@Module({
  imports: [SettingsModule],
  controllers: [PricingController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}

