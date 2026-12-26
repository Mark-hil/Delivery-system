import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Camera, CameraDirection, CameraResultType, CameraSource } from "@capacitor/camera";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Geolocation } from "@capacitor/geolocation";
import { Share } from "@capacitor/share";

export function isNativeMobile(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getNativePlatform(): "ios" | "android" | "web" {
  try {
    const platform = Capacitor.getPlatform();
    if (platform === "ios" || platform === "android") return platform;
  } catch {
    // Fallback to web
  }
  return "web";
}

export async function captureNativePhotoDataUrl(
  mode: "camera" | "prompt" = "prompt",
  direction: "front" | "rear" = "rear"
): Promise<string | null> {
  if (!isNativeMobile()) return null;

  const photo = await Camera.getPhoto({
    quality: 85,
    width: 1080,
    allowEditing: false,
    resultType: CameraResultType.DataUrl,
    source: mode === "camera" ? CameraSource.Camera : CameraSource.Prompt,
    direction: direction === "front" ? CameraDirection.Front : CameraDirection.Rear,
    correctOrientation: true,
  });

  return photo.dataUrl ?? null;
}

export async function ensureNativeLocationPermission(): Promise<boolean> {
  if (!isNativeMobile()) return true;
  try {
    const status = await Geolocation.checkPermissions();
    if (status.location === "granted" || status.coarseLocation === "granted") {
      return true;
    }
    const requested = await Geolocation.requestPermissions();
    return requested.location === "granted" || requested.coarseLocation === "granted";
  } catch {
    return false;
  }
}

export async function shareBlobNatively(
  blob: Blob,
  filename: string,
  title = "SwiftSend Document"
): Promise<boolean> {
  if (!isNativeMobile()) return false;

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error("Failed to encode file"));
    reader.readAsDataURL(blob);
  });

  const saved = await Filesystem.writeFile({
    path: filename,
    data: base64Data,
    directory: Directory.Cache,
    recursive: true,
  });

  await Share.share({
    title,
    url: saved.uri,
    dialogTitle: title,
  });

  return true;
}

export async function openCheckoutBrowser(url: string): Promise<boolean> {
  if (!isNativeMobile()) return false;
  await Browser.open({
    url,
    presentationStyle: "popover",
  });
  return true;
}

export async function closeCheckoutBrowser(): Promise<void> {
  if (!isNativeMobile()) return;
  try {
    await Browser.close();
  } catch {
    // Browser may already be dismissed
  }
}

export function subscribeNativeAppUrlOpen(
  handler: (url: string) => void
): () => void {
  if (!isNativeMobile()) return () => {};
  let removed = false;
  const listenerPromise = App.addListener("appUrlOpen", (event) => {
    if (!removed && event?.url) {
      handler(event.url);
    }
  });
  return () => {
    removed = true;
    listenerPromise.then((handle) => handle.remove()).catch(() => {});
  };
}

