import { Controller, Get, Optional } from "@nestjs/common";
import { AppService } from "./app.service.js";
import { PrismaService } from "./database/prisma.service.js";
import { RedisService } from "./database/redis.service.js";

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly redis?: RedisService
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get("health")
  async getHealth() {
    const cacheMode = this.redis?.getMode?.() ?? "unknown";
    if (!this.prisma) {
      return { status: "ok", database: "not_configured", cache: cacheMode };
    }
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: "ok",
        database: "up",
        cache: cacheMode,
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      return {
        status: "degraded",
        database: "down",
        cache: cacheMode,
        error: (err as Error).message,
        timestamp: new Date().toISOString(),
      };
    }
  }
}
