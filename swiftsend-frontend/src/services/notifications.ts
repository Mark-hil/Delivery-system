import { RiderDocument } from "@/types";
import { daysUntil } from "@/utils/formatters";
import { getNativePlatform, isNativeMobile } from "@/services/nativeBridge";
import { registerPushDeviceToken, unregisterPushDeviceToken } from "@/services/mockApi";
import { LocalNotifications } from "@capacitor/local-notifications";
import { PushNotifications } from "@capacitor/push-notifications";

let scheduledTimers: number[] = [];
let activePushToken: string | null = null;
let pushListenersRegistered = false;

export async function registerForLocalNotifications(): Promise<boolean> {
  if (isNativeMobile()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === "granted") return true;
      const req = await LocalNotifications.requestPermissions();
      return req.display === "granted";
    } catch {
      return false;
    }
  }

  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;

  // Modern browsers require Notification.requestPermission() inside a user gesture handler
  return new Promise((resolve) => {
    const requestOnGesture = async () => {
      window.removeEventListener("pointerdown", requestOnGesture);
      window.removeEventListener("keydown", requestOnGesture);
      try {
        const result = await Notification.requestPermission();
        resolve(result === "granted");
      } catch {
        resolve(false);
      }
    };
    window.addEventListener("pointerdown", requestOnGesture, { once: true, passive: true });
    window.addEventListener("keydown", requestOnGesture, { once: true, passive: true });
  });
}

export async function registerNativePushNotifications(): Promise<void> {
  if (!isNativeMobile()) return;
  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === "prompt") {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== "granted") return;

    if (!pushListenersRegistered) {
      pushListenersRegistered = true;
      PushNotifications.addListener("registration", async (token) => {
        activePushToken = token.value;
        await registerPushDeviceToken(token.value, getNativePlatform());
      });
      PushNotifications.addListener("pushNotificationReceived", (notification) => {
        if (notification?.title || notification?.body) {
          showLocalNotification(
            notification.title || "SwiftSend",
            notification.body || ""
          );
        }
      });
    }

    await PushNotifications.register();
    if (activePushToken) {
      await registerPushDeviceToken(activePushToken, getNativePlatform());
    }
  } catch {
    // Non-fatal if Firebase google-services.json / APNs entitlement is not yet attached
  }
}

export async function unregisterNativePushNotifications(): Promise<void> {
  if (!activePushToken) return;
  const tok = activePushToken;
  activePushToken = null;
  await unregisterPushDeviceToken(tok);
}

function notify(title: string, body: string) {
  if (isNativeMobile()) {
    LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 2_000_000_000),
          title,
          body,
          schedule: { at: new Date(Date.now() + 250) },
        },
      ],
    }).catch(() => {});
    return;
  }

  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, icon: "/logo-mark.png" });
  } catch {
    // Fail silently in unsupported webviews
  }
}

export function showLocalNotification(title: string, body: string): void {
  notify(title, body);
}

const WARNING_WINDOWS_DAYS = [14, 7, 1];

export async function scheduleDocumentExpiryReminders(documents: RiderDocument[]): Promise<void> {
  scheduledTimers.forEach((id) => window.clearTimeout(id));
  scheduledTimers = [];

  for (const doc of documents) {
    if (!doc.required || !doc.expiresAt) continue;
    const remaining = daysUntil(doc.expiresAt);

    if (remaining <= 0) {
      notify(
        "Document expired",
        `Your ${doc.label} has expired. Upload a valid copy to keep accepting deliveries.`
      );
      continue;
    }

    const nextWindow = WARNING_WINDOWS_DAYS.find((w) => w <= remaining);
    if (nextWindow) {
      const fireInMs = Math.max((remaining - nextWindow) * 24 * 60 * 60 * 1000, 2000);
      const id = window.setTimeout(() => {
        notify(
          "Document expiring soon",
          `Your ${doc.label} expires in ${nextWindow} day${nextWindow === 1 ? "" : "s"}. Renew it to avoid losing access.`
        );
      }, fireInMs);
      scheduledTimers.push(id);
    }
  }
}

export function hasExpiredRequiredDocument(documents: RiderDocument[]): boolean {
  return documents.some((d) => d.required && d.expiresAt && daysUntil(d.expiresAt) <= 0);
}

export function documentsExpiringSoon(documents: RiderDocument[], withinDays = 14): RiderDocument[] {
  return documents.filter(
    (d) => d.required && d.expiresAt && daysUntil(d.expiresAt) > 0 && daysUntil(d.expiresAt) <= withinDays
  );
}
