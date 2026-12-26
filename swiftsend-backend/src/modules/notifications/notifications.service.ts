import { Injectable, Logger, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as crypto from "crypto";
import { PrismaService } from "../../database/prisma.service.js";
import { SettingsService } from "../settings/settings.service.js";

interface ServiceAccountJson {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private cachedAccessToken: { token: string; expiresAtMs: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly config?: ConfigService,
    @Optional() private readonly settingsService?: SettingsService
  ) {}

  async registerDeviceToken(userId: string, token: string, platform: string) {
    const cleanToken = token.trim();
    const record = await this.prisma.deviceToken.upsert({
      where: { token: cleanToken },
      update: { userId, platform },
      create: { userId, token: cleanToken, platform },
    });
    return { success: true, id: record.id, platform: record.platform };
  }

  async removeDeviceToken(userId: string, token: string) {
    const cleanToken = token.trim();
    await this.prisma.deviceToken.deleteMany({
      where: { userId, token: cleanToken },
    });
    return { success: true };
  }

  private getServiceAccount(): ServiceAccountJson | null {
    const raw = this.config?.get<string>("FCM_SERVICE_ACCOUNT_JSON")?.trim();
    if (!raw) return null;
    try {
      const jsonStr = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
      const parsed = JSON.parse(jsonStr) as ServiceAccountJson;
      if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
        return null;
      }
      return parsed;
    } catch {
      this.logger.warn("Invalid FCM_SERVICE_ACCOUNT_JSON format; skipping push delivery");
      return null;
    }
  }

  private async getGoogleAccessToken(sa: ServiceAccountJson): Promise<string> {
    if (this.cachedAccessToken && Date.now() < this.cachedAccessToken.expiresAtMs - 60_000) {
      return this.cachedAccessToken.token;
    }

    const iat = Math.floor(Date.now() / 1000);
    const exp = iat + 3600;
    const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
    const claimSet = Buffer.from(
      JSON.stringify({
        iss: sa.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: sa.token_uri || "https://oauth2.googleapis.com/token",
        iat,
        exp,
      })
    ).toString("base64url");

    const unsignedJwt = `${header}.${claimSet}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(unsignedJwt);
    const signature = signer.sign(sa.private_key, "base64url");
    const assertion = `${unsignedJwt}.${signature}`;

    const res = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`FCM OAuth token failed: ${errText}`);
    }

    const body = (await res.json()) as { access_token: string; expires_in?: number };
    this.cachedAccessToken = {
      token: body.access_token,
      expiresAtMs: Date.now() + (body.expires_in ?? 3600) * 1000,
    };
    return body.access_token;
  }

  async sendToUsers(userIds: string[], payload: PushPayload): Promise<{ sent: number }> {
    const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueUserIds.length === 0) return { sent: 0 };

    if (this.settingsService) {
      try {
        const settings = await this.settingsService.getSettings();
        if (settings.pushEnabled === false) {
          return { sent: 0 };
        }
      } catch {
        // Proceed if settings cache lookup fails
      }
    }

    const sa = this.getServiceAccount();
    if (!sa) {
      return { sent: 0 };
    }

    const tokens = await this.prisma.deviceToken?.findMany?.({
      where: { userId: { in: uniqueUserIds } },
      select: { id: true, token: true },
    });
    if (!tokens || tokens.length === 0) return { sent: 0 };

    let accessToken: string;
    try {
      accessToken = await this.getGoogleAccessToken(sa);
    } catch (err) {
      this.logger.warn(`Unable to acquire FCM token: ${(err as Error).message}`);
      return { sent: 0 };
    }

    const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`;
    let sent = 0;

    for (const device of tokens) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: device.token,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              data: payload.data ?? {},
              android: {
                priority: "high",
                notification: { sound: "default" },
              },
              apns: {
                payload: {
                  aps: { sound: "default" },
                },
              },
            },
          }),
        });

        if (res.ok) {
          sent++;
        } else if (res.status === 404 || res.status === 400) {
          // Prune unregistered / invalid FCM tokens automatically
          await this.prisma.deviceToken.delete({ where: { id: device.id } }).catch(() => null);
        }
      } catch {
        // Non-fatal per device
      }
    }

    return { sent };
  }
}

