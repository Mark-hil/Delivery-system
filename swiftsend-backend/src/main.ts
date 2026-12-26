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

  // Security Headers (allow served React SPA + Leaflet/OSM/Google Maps/Fonts/Cloudinary assets)
  app.use(
    helmet({
      contentSecurityPolicy: isProd
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: [
                "'self'",
                "'unsafe-inline'",
                "https://maps.googleapis.com",
              ],
              styleSrc: [
                "'self'",
                "'unsafe-inline'",
                "https://fonts.googleapis.com",
              ],
              fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
              imgSrc: [
                "'self'",
                "data:",
                "blob:",
                "https://*.tile.openstreetmap.org",
                "https://tile.openstreetmap.org",
                "https://*.google.com",
                "https://*.googleapis.com",
                "https://*.gstatic.com",
                "https://res.cloudinary.com",
              ],
              connectSrc: [
                "'self'",
                "ws:",
                "wss:",
                "https://nominatim.openstreetmap.org",
                "https://photon.komoot.io",
                "https://router.project-osrm.org",
                "https://maps.googleapis.com",
                "https://api.paystack.co",
              ],
              frameSrc: ["'self'", "https://checkout.paystack.com"],
            },
          }
        : false, // Allows Swagger UI to render smoothly in non-prod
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

  // Cross-Origin Resource Sharing (supports web FRONTEND_URL + Capacitor native mobile origins)
  const capacitorOrigins = ["capacitor://localhost", "https://localhost", "http://localhost"];
  const rawOrigins = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const allowedCorsOrigins = Array.from(new Set([...rawOrigins, ...capacitorOrigins]));
  app.enableCors({
    origin: rawOrigins.length > 0 ? allowedCorsOrigins : true,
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

  // Serve compiled React SPA bundle when co-hosted in single-service Docker deployments
  const frontendDistCandidates = [
    process.env.FRONTEND_DIST_DIR,
    path.resolve(process.cwd(), "public"),
  ].filter((p): p is string => Boolean(p));
  const frontendDist = frontendDistCandidates.find((dir) =>
    fs.existsSync(path.join(dir, "index.html"))
  );
  if (frontendDist) {
    app.use(express.static(frontendDist, { maxAge: "7d", index: false }));
  }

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

  await app.init();

  if (frontendDist) {
    const indexHtmlPath = path.join(frontendDist, "index.html");
    const expressApp = app.getHttpAdapter().getInstance();
    expressApp.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      if (
        req.path === "/api" ||
        req.path.startsWith("/api/") ||
        req.path.startsWith("/uploads/") ||
        req.path.startsWith("/socket.io") ||
        req.path.startsWith("/.well-known/")
      ) {
        return next();
      }
      if (req.path.startsWith("/assets/") || path.extname(req.path)) {
        return res
          .status(404)
          .set("Cache-Control", "no-store")
          .type("text/plain")
          .send("Static asset not found");
      }
      return res.sendFile(indexHtmlPath, {
        headers: { "Cache-Control": "no-cache, no-store, must-revalidate" },
      });
    });
  }

  const port = Number(process.env.PORT || 4000);
  const backendUrl = process.env.BACKEND_URL || `http://localhost:${port}`;
  await app.listen(port, "0.0.0.0");
  console.log(`🚀 SwiftSend Backend running at ${backendUrl}/api`);
  if (frontendDist) {
    console.log(`🌐 Serving SwiftSend Frontend SPA from ${frontendDist}`);
  }
  if (!isProd) {
    console.log(`📚 Interactive Swagger API Docs: ${backendUrl}/api/docs`);
  }
}

await bootstrap();
