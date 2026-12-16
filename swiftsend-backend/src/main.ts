import * as dns from "dns";
import * as path from "path";
import * as fs from "fs";
import express from "express";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { ValidationPipe } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { AppModule } from "./app.module.js";

// Prefer IPv4 DNS records first to prevent Node.js fetch (undici) from timing out
// on dual-stack Cloudflare endpoints (such as Arkesel SMS and OSRM) when IPv6 is unreachable.
dns.setDefaultResultOrder("ipv4first");

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  // Raise JSON body limit so base64 document / selfie uploads don't get truncated or rejected (default is 100KB)
  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ extended: true, limit: "15mb" }));

  const isProd = process.env.NODE_ENV === "production";

  // Security Headers (allow cross-origin image loading from http://localhost:5173)
  app.use(
    helmet({
      contentSecurityPolicy: isProd ? undefined : false, // Allows Swagger UI to render smoothly in non-prod
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  // Serve local fallback uploaded files from /uploads when Cloudinary / S3 is not configured
  const uploadsRoot = path.resolve(process.cwd(), "uploads");
  fs.mkdirSync(uploadsRoot, { recursive: true });
  app.useStaticAssets(uploadsRoot, {
    prefix: "/uploads/",
    setHeaders: (res) => {
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Access-Control-Allow-Origin", process.env.FRONTEND_URL || "*");
    },
  });

  // Cross-Origin Resource Sharing (supports single origin or comma-separated list in FRONTEND_URL)
  const rawOrigins = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: rawOrigins.length > 1 ? rawOrigins : rawOrigins[0] || true,
    credentials: true,
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
  });

  // Global API Route Prefix
  app.setGlobalPrefix("api");

  // Global DTO Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    })
  );

  // OpenAPI / Swagger Documentation (non-production only)
  if (!isProd) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("SwiftSend Enterprise API")
      .setDescription("Enterprise Backend API for SwiftSend Customer, Rider, and Admin Portals")
      .setVersion("1.0.0")
      .addBearerAuth(
        {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          name: "JWT",
          description: "Enter your JWT token",
          in: "header",
        },
        "access-token"
      )
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("api/docs", app, document, {
      customSiteTitle: "SwiftSend API Documentation",
    });
  }

  const port = Number(process.env.PORT || 4000);
  const backendUrl = process.env.BACKEND_URL || `http://localhost:${port}`;
  await app.listen(port);
  console.log(`🚀 SwiftSend Backend running at ${backendUrl}/api`);
  if (!isProd) {
    console.log(`📚 Interactive Swagger API Docs: ${backendUrl}/api/docs`);
  }
}

await bootstrap();
