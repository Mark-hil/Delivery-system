import { mockDelay } from "@/utils/mockDelay";
import { getPolicyAcceptances } from "@/services/policy";
import {
  appendScheduledNoteToInstructions,
  extractScheduledLabelFromInstructions,
  formatScheduledWindow,
} from "@/utils/schedule";
import {
  AdminUser,
  CustomerUser,
  DeliveryRequest,
  DocumentKind,
  OtpChallenge,
  RiderDocument,
  RiderUser,
  PolicyAcceptance,
} from "@/types";

/**
 * API service layer connecting SwiftSend Frontend to the NestJS Backend (`VITE_API_BASE_URL`)
 * with automatic JWT access/refresh token handling and seamless offline fallback to in-memory state
 * when the backend server is unreachable.
 */

const API_BASE_URL: string =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ?? "";

const ACCESS_TOKEN_KEY = "swiftsend_access_token";
const REFRESH_TOKEN_KEY = "swiftsend_refresh_token";
const lastVerifiedOtpByDest = new Map<string, string>();
const authExpiredListeners = new Set<() => void>();

export function onAuthExpired(listener: () => void): () => void {
  authExpiredListeners.add(listener);
  return () => {
    authExpiredListeners.delete(listener);
  };
}

function saveTokens(tokens?: { accessToken?: string; refreshToken?: string }) {
  if (!tokens || typeof window === "undefined") return;
  if (tokens.accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  if (tokens.refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

export function clearAuthTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export function hasActiveAuthToken(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(localStorage.getItem(ACCESS_TOKEN_KEY));
}

/**
 * Calls the live NestJS backend.
 * - Returns `{ ok: true, data }` when the backend responds with 2xx.
 * - Throws an `Error` with the backend's message when the backend responds with 4xx/5xx.
 * - Returns `{ ok: false }` ONLY when a network error occurs (backend is offline), allowing callers
 *   to fall back to the local demo database seamlessly.
 */
async function apiCall<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<{ ok: true; data: T } | { ok: false }> {
  const token = typeof window !== "undefined" ? localStorage.getItem(ACCESS_TOKEN_KEY) : null;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    return { ok: false };
  }

  if (
    res.status === 401 &&
    path !== "/auth/login" &&
    path !== "/auth/refresh" &&
    typeof window !== "undefined"
  ) {
    if (retryOn401) {
      const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
      if (refreshToken) {
        try {
          const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken }),
          });
          if (refreshRes.ok) {
            const refreshText = await refreshRes.text();
            if (refreshText && refreshText.trim().length > 0) {
              const parsed: unknown = JSON.parse(refreshText);
              if (
                typeof parsed === "object" &&
                parsed !== null &&
                "accessToken" in parsed &&
                typeof parsed.accessToken === "string"
              ) {
                saveTokens({
                  accessToken: parsed.accessToken,
                  refreshToken:
                    "refreshToken" in parsed && typeof parsed.refreshToken === "string"
                      ? parsed.refreshToken
                      : undefined,
                });
                return apiCall<T>(path, options, false);
              }
            }
          }
        } catch {
          // Ignore refresh network or response errors and expire the stale session below.
        }
      }
    }

    clearAuthTokens();
    authExpiredListeners.forEach((cb) => cb());
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const text = await res.text();
      if (text && text.trim().length > 0) {
        const errBody = JSON.parse(text);
        if (errBody?.message) {
          message = Array.isArray(errBody.message)
            ? errBody.message.join(", ")
            : String(errBody.message);
        }
      }
    } catch {
      // keep default message
    }
    throw new Error(message);
  }

  const text = await res.text();
  const data = (text && text.trim().length > 0 ? JSON.parse(text) : null) as T;
  return { ok: true, data };
}

export async function uploadMediaToCloud(
  fileOrBase64: File | string,
  kind: "document" | "face" | "proof" | "avatar" = "document"
): Promise<string> {
  let dataUri: string;

  if (typeof fileOrBase64 === "string") {
    dataUri = fileOrBase64;
  } else {
    dataUri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(fileOrBase64);
    });
  }

  try {
    const res = await apiCall<{ publicUrl: string; fileKey: string }>(
      "/uploads/direct",
      {
        method: "POST",
        body: JSON.stringify({ dataUri, kind }),
      },
      false
    );

    if (res.ok && res.data.publicUrl) {
      return res.data.publicUrl;
    }
  } catch {
    // Fall back to local dataUri if network upload fails
  }

  return dataUri;
}

export async function uploadProfilePhoto(dataUri: string): Promise<string> {
  try {
    const res = await apiCall<{ publicUrl: string }>(
      "/uploads/direct",
      {
        method: "POST",
        body: JSON.stringify({ dataUri, kind: "avatar" }),
      },
      false
    );
    if (res.ok && res.data.publicUrl) {
      return res.data.publicUrl;
    }
  } catch {
    // Fall back to compressed local dataUri if direct upload endpoint is unavailable
  }
  return dataUri;
}

export async function persistProfilePhoto(
  profilePhotoUrl: string
): Promise<{ profilePhotoUrl: string; synced: boolean }> {
  try {
    const res = await apiCall<{ profilePhotoUrl: string }>("/auth/profile/photo", {
      method: "PATCH",
      body: JSON.stringify({ profilePhotoUrl }),
    });
    if (res.ok) {
      return { profilePhotoUrl: res.data.profilePhotoUrl ?? profilePhotoUrl, synced: true };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    // Surface explicit validation errors (400/413/422); fall back to device storage if offline/404
    if (msg && !/\((404|500|502|503|504)\)/.test(msg) && !/unreachable|failed to fetch/i.test(msg)) {
      throw err;
    }
  }
  return { profilePhotoUrl, synced: false };
}

export async function logout(): Promise<void> {
  const refreshToken =
    typeof window !== "undefined" ? localStorage.getItem(REFRESH_TOKEN_KEY) : null;
  try {
    await apiCall("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken: refreshToken ?? undefined }),
    }, false);
  } catch {
    // Ignore logout errors
  } finally {
    clearAuthTokens();
  }
}

export async function deleteMyAccount(): Promise<{ message: string }> {
  const res = await apiCall<{ success?: boolean; message?: string }>("/auth/account", {
    method: "DELETE",
  });
  if (res.ok) {
    clearAuthTokens();
    return {
      message:
        res.data?.message || "Your SwiftSend account has been deleted.",
    };
  }
  throw new Error("Could not reach the server to delete your account.");
}

export async function registerPushDeviceToken(
  token: string,
  platform: "ios" | "android" | "web"
): Promise<void> {
  try {
    await apiCall("/notifications/device-token", {
      method: "POST",
      body: JSON.stringify({ token, platform }),
    });
  } catch {
    // Non-fatal if offline
  }
}

export async function unregisterPushDeviceToken(token: string): Promise<void> {
  try {
    await apiCall("/notifications/device-token", {
      method: "DELETE",
      body: JSON.stringify({ token }),
    });
  } catch {
    // Non-fatal
  }
}

// ---------------------------------------------------------------------------
// In-memory demo state (no plaintext passwords or secrets in the client bundle)
// ---------------------------------------------------------------------------

let customerDb: CustomerUser[] = [
  {
    id: "cust-1",
    role: "customer",
    fullName: "Ama Owusu",
    phone: "0248125567",
    email: "ama.owusu@email.com",
    avatarInitials: "AO",
  },
];

function futureDate(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString();
}

function freshDocumentSet(opts?: { expired?: boolean }): RiderDocument[] {
  const idExpiry = opts?.expired ? futureDate(-2) : futureDate(400);
  const licenseExpiry = opts?.expired ? futureDate(-2) : futureDate(21);
  const insuranceExpiry = opts?.expired ? futureDate(-2) : futureDate(180);
  return [
    { kind: "idFront", label: "National ID (front)", required: true, uri: "mock://id-front.jpg", uploadedAt: futureDate(-30), expiresAt: idExpiry },
    { kind: "idBack", label: "National ID (back)", required: true, uri: "mock://id-back.jpg", uploadedAt: futureDate(-30), expiresAt: idExpiry },
    { kind: "drivingLicense", label: "Driving license", required: true, uri: "mock://license.jpg", uploadedAt: futureDate(-30), expiresAt: licenseExpiry },
    { kind: "insurance", label: "Vehicle insurance", required: true, uri: "mock://insurance.jpg", uploadedAt: futureDate(-30), expiresAt: insuranceExpiry },
    { kind: "others", label: "Other supporting document", required: false, uri: null, uploadedAt: null, expiresAt: null },
  ];
}

let riderDb: RiderUser[] = [
  {
    id: "rider-1",
    role: "rider",
    fullName: "Kwame Mensah",
    phone: "0204451198",
    email: "kwame.mensah@email.com",
    vehicleType: "bike",
    plateNumber: "GT 4471-22",
    rating: 4.9,
    trips: 312,
    isOnline: true,
    documents: freshDocumentSet(),
    facePhotoUri: "mock://face-kwame.jpg",
  },
  {
    id: "rider-2",
    role: "rider",
    fullName: "Expired Eric",
    phone: "0551112222",
    email: "eric.expired@email.com",
    vehicleType: "car",
    plateNumber: "GT 9090-20",
    rating: 4.6,
    trips: 140,
    isOnline: false,
    documents: freshDocumentSet({ expired: true }),
    facePhotoUri: "mock://face-eric.jpg",
  },
];

let adminDb: AdminUser[] = [
  {
    id: "admin-1",
    role: "admin",
    fullName: "Nana Adjei",
    email: "admin@swiftsend.app",
  },
];

let otpStore: OtpChallenge[] = [];

// ---------------------------------------------------------------------------
// Platform settings — a single mutable source of truth that the Admin Settings
// screen edits and that the rest of the app (fare calculation, home promo banner)
// actually reads from. This is what makes "admin can edit everything" real rather
// than cosmetic: changing a value here changes behaviour everywhere else.
// ---------------------------------------------------------------------------

export interface PlatformSettings {
  baseFee: number;
  perKmRate: number;
  serviceFee: number;
  riderCommissionPercent: number;
  minWithdrawalAmount?: number;
  withdrawalFee?: number;
  capDistanceKm: number;
  surgeEnabled: boolean;
  surgeMultiplier: number;
  peakHours: string;
  activeRegions: string;
  coverageRadiusKm: number;
  pushEnabled: boolean;
  smsEnabled: boolean;
  maintenanceMode: boolean;
  appVersion: string;
  promoTitle: string;
  promoSubtitle: string;
  promoPercentLabel: string;
}

export interface VehicleTariff {
  vehicleType: DeliveryRequest["vehicleType"];
  baseFee: number;
  includedKm: number;
  perKmRate: number;
  minFee: number;
  maxFee: number;
}

let platformSettings: PlatformSettings = {
  baseFee: 15,
  perKmRate: 3.5,
  serviceFee: 2,
  riderCommissionPercent: 80,
  minWithdrawalAmount: 20,
  withdrawalFee: 1,
  capDistanceKm: 50,
  surgeEnabled: false,
  surgeMultiplier: 1.5,
  peakHours: "07:00-09:00,17:00-19:00",
  activeRegions: "Greater Accra, Kumasi, Takoradi",
  coverageRadiusKm: 25,
  pushEnabled: true,
  smsEnabled: true,
  maintenanceMode: false,
  appVersion: "1.0.0",
  promoTitle: "Get 20% off your next 3 deliveries",
  promoSubtitle: "Use code SWIFT20 at checkout",
  promoPercentLabel: "20% OFF",
};

let vehicleTariffs: VehicleTariff[] = [
  { vehicleType: "bike", baseFee: 15, includedKm: 3, perKmRate: 2.5, minFee: 15, maxFee: 60 },
  { vehicleType: "car", baseFee: 25, includedKm: 3, perKmRate: 3.5, minFee: 25, maxFee: 120 },
  { vehicleType: "van", baseFee: 40, includedKm: 3, perKmRate: 5.0, minFee: 40, maxFee: 200 },
  { vehicleType: "truck", baseFee: 80, includedKm: 5, perKmRate: 8.0, minFee: 80, maxFee: 300 },
];

export async function fetchTariffs(): Promise<VehicleTariff[]> {
  try {
    const res = await apiCall<VehicleTariff[]>("/pricing/tariffs");
    if (res.ok && Array.isArray(res.data)) {
      vehicleTariffs = res.data;
      return res.data;
    }
  } catch {
    // Fall back to default tariffs
  }
  return [...vehicleTariffs];
}

export async function updateTariff(
  vehicleType: VehicleTariff["vehicleType"],
  patch: Partial<Omit<VehicleTariff, "vehicleType">>
): Promise<VehicleTariff> {
  const res = await apiCall<VehicleTariff>(`/admin/pricing/tariffs/${vehicleType}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  if (res.ok) {
    vehicleTariffs = vehicleTariffs.map((t) => (t.vehicleType === vehicleType ? res.data : t));
    return res.data;
  }
  await mockDelay(300);
  vehicleTariffs = vehicleTariffs.map((t) =>
    t.vehicleType === vehicleType ? { ...t, ...patch } : t
  );
  return vehicleTariffs.find((t) => t.vehicleType === vehicleType)!;
}

const SETTINGS_CACHE_KEY = "swiftsend_platform_settings_v1";
const settingsListeners = new Set<(s: PlatformSettings) => void>();

export function onPlatformSettingsChange(listener: (s: PlatformSettings) => void): () => void {
  settingsListeners.add(listener);
  return () => {
    settingsListeners.delete(listener);
  };
}

function notifySettingsListeners(next: PlatformSettings) {
  settingsListeners.forEach((cb) => cb(next));
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent("swiftsend:settings-updated", { detail: next }));
    } catch {
      // ignore storage errors
    }
  }
}

function loadCachedSettings(): Partial<PlatformSettings> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Partial<PlatformSettings>) : null;
  } catch {
    return null;
  }
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const cached = loadCachedSettings();
  const res = await apiCall<PlatformSettings>("/settings").catch(() => ({ ok: false as const }));
  if (res.ok && res.data) {
    platformSettings = {
      ...platformSettings,
      ...(cached ?? {}),
      ...res.data,
      maintenanceMode:
        typeof res.data.maintenanceMode === "boolean"
          ? res.data.maintenanceMode
          : Boolean(cached?.maintenanceMode ?? platformSettings.maintenanceMode),
    };
    notifySettingsListeners({ ...platformSettings });
    return { ...platformSettings };
  }
  await mockDelay(150);
  if (cached) {
    platformSettings = { ...platformSettings, ...cached };
  }
  return { ...platformSettings };
}

export async function updatePlatformSettings(patch: Partial<PlatformSettings>): Promise<PlatformSettings> {
  const res = await apiCall<PlatformSettings>("/admin/settings", {
    method: "PATCH",
    body: JSON.stringify(patch),
  }).catch(() => ({ ok: false as const }));
  if (res.ok && res.data) {
    platformSettings = {
      ...platformSettings,
      ...patch,
      ...res.data,
      maintenanceMode:
        typeof res.data.maintenanceMode === "boolean"
          ? res.data.maintenanceMode
          : Boolean(patch.maintenanceMode ?? platformSettings.maintenanceMode),
    };
    notifySettingsListeners({ ...platformSettings });
    return { ...platformSettings };
  }
  await mockDelay(300);
  platformSettings = { ...platformSettings, ...patch };
  notifySettingsListeners({ ...platformSettings });
  return { ...platformSettings };
}

// ---------------------------------------------------------------------------
// Auth — unified login
// ---------------------------------------------------------------------------

export type LoginResult =
  | { role: "customer"; user: CustomerUser }
  | { role: "rider"; user: RiderUser }
  | { role: "admin"; user: AdminUser };

/**
 * The single entry point every login screen uses. It checks the credentials
 * against all three account types and returns whichever one matches — the
 * person never has to tell the app whether they're a customer, rider, or admin.
 */
export async function login(identifier: string, password: string): Promise<LoginResult> {
  const res = await apiCall<LoginResult & { tokens?: { accessToken?: string; refreshToken?: string } }>(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    }
  );
  if (res.ok) {
    saveTokens(res.data.tokens);
    return { role: res.data.role, user: res.data.user } as LoginResult;
  }

  throw new Error("Authentication server is unreachable. Please ensure the backend is running.");
}

// ---------------------------------------------------------------------------
// Registration — Customer
// ---------------------------------------------------------------------------

export async function customerRegister(input: {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  policyAcceptances?: import("@/types").PolicyAcceptance[];
}): Promise<CustomerUser> {
  const res = await apiCall<{ user: CustomerUser; tokens?: { accessToken?: string; refreshToken?: string } }>(
    "/auth/customer/register",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
  if (res.ok) {
    saveTokens(res.data.tokens);
    return res.data.user;
  }

  throw new Error("Registration server is unreachable. Please ensure the backend is running.");
}

// ---------------------------------------------------------------------------
// Registration — Rider
// ---------------------------------------------------------------------------

export async function riderRegister(input: {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  vehicleType: RiderUser["vehicleType"];
  plateNumber: string;
  documents: RiderDocument[];
  facePhotoUri: string;
  policyAcceptances?: import("@/types").PolicyAcceptance[];
}): Promise<RiderUser> {
  const res = await apiCall<{ user: RiderUser; tokens?: { accessToken?: string; refreshToken?: string } }>(
    "/auth/rider/register",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
  if (res.ok) {
    saveTokens(res.data.tokens);
    return res.data.user;
  }

  throw new Error("Registration server is unreachable. Please ensure the backend is running.");
}

export async function riderSubmitDocuments(
  riderId: string,
  documents: RiderDocument[]
): Promise<RiderUser> {
  const res = await apiCall<RiderUser>("/rider/documents", {
    method: "POST",
    body: JSON.stringify({ documents }),
  });
  if (res.ok) {
    return res.data;
  }

  await mockDelay(900);
  const idx = riderDb.findIndex((u) => u.id === riderId);
  if (idx === -1) throw new Error("Rider not found.");
  const renewed = documents.map((d) =>
    d.required ? { ...d, expiresAt: futureDate(365), uploadedAt: new Date().toISOString() } : d
  );
  riderDb[idx] = { ...riderDb[idx], documents: renewed };
  return riderDb[idx];
}

// ---------------------------------------------------------------------------
// OTP (used for rider/customer registration verification AND password reset)
// ---------------------------------------------------------------------------

export async function requestOtp(destination: string, purpose: OtpChallenge["purpose"]): Promise<string> {
  const res = await apiCall<{ sent: boolean; devCode?: string }>("/auth/otp/request", {
    method: "POST",
    body: JSON.stringify({ destination, purpose }),
  });
  if (res.ok) {
    return res.data.devCode ?? "Sent via SMS";
  }

  await mockDelay(500);
  // A real backend never returns the code — it texts/emails it. We return it here only
  // so the demo can display it on-screen via a toast, keeping the flow testable offline.
  const code = String(Math.floor(100000 + Math.random() * 900000));
  otpStore = otpStore.filter((o) => !(o.destination === destination && o.purpose === purpose));
  otpStore.push({ destination, purpose, code });
  return code;
}

export async function verifyOtp(
  destination: string,
  purpose: OtpChallenge["purpose"],
  code: string
): Promise<boolean> {
  const res = await apiCall<{ verified: boolean }>("/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify({ destination, purpose, code }),
  });
  if (res.ok) {
    if (res.data.verified) {
      lastVerifiedOtpByDest.set(destination.toLowerCase().trim(), code);
    }
    return Boolean(res.data.verified);
  }

  await mockDelay(500);
  const match = otpStore.find(
    (o) => o.destination === destination && o.purpose === purpose && o.code === code
  );
  if (match) {
    lastVerifiedOtpByDest.set(destination.toLowerCase().trim(), code);
  }
  return Boolean(match);
}

/** Works for any account type, since Login is unified and a person may not
 * remember whether they registered as a customer or a rider. */
export async function resetPassword(email: string, newPassword: string): Promise<void> {
  const otpCode = lastVerifiedOtpByDest.get(email.toLowerCase().trim()) || "000000";
  const res = await apiCall<{ reset: boolean }>("/auth/password-reset", {
    method: "POST",
    body: JSON.stringify({ email, newPassword, otpCode }),
  });
  if (res.ok) {
    lastVerifiedOtpByDest.delete(email.toLowerCase().trim());
    return;
  }

  throw new Error("Authentication server is unreachable. Please ensure the backend is running.");
}

// ---------------------------------------------------------------------------
// Delivery lifecycle (customer side)
// ---------------------------------------------------------------------------

export interface DeliveryEstimate {
  distanceKm: number;
  etaMinutes: number;
  includedKm?: number;
  billableKm?: number;
  baseFee: number;
  distanceFee: number;
  surgeMultiplier?: number;
  surgeFee?: number;
  surgeActive?: boolean;
  deliveryFee?: number;
  serviceFee: number;
  totalFee: number;
  riderPayout?: number;
  platformFee?: number;
  capped?: boolean;
  minApplied?: boolean;
}

export async function estimateDelivery(input: {
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat?: number;
  pickupLng?: number;
  dropoffLat?: number;
  dropoffLng?: number;
  vehicleType: DeliveryRequest["vehicleType"];
}): Promise<DeliveryEstimate> {
  try {
    const res = await apiCall<DeliveryEstimate>("/deliveries/estimate", {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (res.ok) {
      return res.data;
    }
  } catch {
    // Fall back to local calculation below if estimate endpoint fails
  }

  await mockDelay(400);
  const distanceKm = 6.2;
  const etaMinutes = Math.round(distanceKm * 3 + 5);
  const tariff = vehicleTariffs.find((t) => t.vehicleType === input.vehicleType) ?? vehicleTariffs[0];
  const includedKm = tariff.includedKm;
  const billableKm = Math.max(0, Math.round((distanceKm - includedKm) * 100) / 100);
  const baseFee = tariff.baseFee;
  const distanceFee = Math.round(billableKm * tariff.perKmRate * 100) / 100;
  let deliveryFee = Math.max(tariff.minFee, baseFee + distanceFee);
  let capped = false;
  if (distanceKm <= platformSettings.capDistanceKm && deliveryFee > tariff.maxFee) {
    deliveryFee = tariff.maxFee;
    capped = true;
  }
  const serviceFee = platformSettings.serviceFee;
  const totalFee = Math.round((deliveryFee + serviceFee) * 100) / 100;
  const riderPayout = Math.round(((deliveryFee * platformSettings.riderCommissionPercent) / 100) * 100) / 100;
  const platformFee = Math.round((totalFee - riderPayout) * 100) / 100;
  return {
    distanceKm,
    etaMinutes,
    includedKm,
    billableKm,
    baseFee,
    distanceFee,
    surgeMultiplier: 1.0,
    surgeFee: 0,
    surgeActive: false,
    deliveryFee,
    serviceFee,
    totalFee,
    riderPayout,
    platformFee,
    capped,
    minApplied: false,
  };
}

export async function cancelDelivery(deliveryId: string): Promise<void> {
  if (!deliveryId) return;
  try {
    await apiCall(`/deliveries/${encodeURIComponent(deliveryId)}/cancel`, {
      method: "POST",
    });
  } catch {
    // Non-fatal if offline or already cancelled
  }
}

const SCHEDULED_META_KEY = "swiftsend_scheduled_pickups_v1";

function loadScheduledMetaMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SCHEDULED_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveScheduledMeta(ids: Array<string | undefined>, scheduledAt?: string): void {
  if (!scheduledAt) return;
  try {
    const map = loadScheduledMetaMap();
    ids.forEach((id) => {
      if (id) map[id] = scheduledAt;
    });
    localStorage.setItem(SCHEDULED_META_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage limits
  }
}

function resolveScheduleFields(raw: {
  id?: string;
  trackingNumber?: string;
  deliveryType?: "immediate" | "scheduled";
  delivery_type?: "immediate" | "scheduled";
  scheduledAt?: string;
  scheduled_at?: string;
  instructions?: string;
}): {
  deliveryType: "immediate" | "scheduled";
  scheduledAt?: string;
  scheduledLabel?: string;
} {
  const map = loadScheduledMetaMap();
  const cachedIso =
    (raw.id ? map[raw.id] : undefined) ||
    (raw.trackingNumber ? map[raw.trackingNumber] : undefined);
  const scheduledAt = raw.scheduledAt || raw.scheduled_at || cachedIso;
  const extractedLabel = extractScheduledLabelFromInstructions(raw.instructions) ?? undefined;
  const deliveryType: "immediate" | "scheduled" =
    raw.deliveryType === "scheduled" ||
    raw.delivery_type === "scheduled" ||
    Boolean(scheduledAt || extractedLabel)
      ? "scheduled"
      : "immediate";
  const scheduledLabel = scheduledAt
    ? formatScheduledWindow(scheduledAt)
    : extractedLabel;

  return { deliveryType, scheduledAt, scheduledLabel };
}

export async function requestRider(
  draft: Omit<DeliveryRequest, "id" | "status" | "createdAt"> & {
    pickupLat?: number;
    pickupLng?: number;
    dropoffLat?: number;
    dropoffLng?: number;
    paymentMethod?: "mobile_money" | "card";
    promoCode?: string;
    discountAmount?: number;
    originalTotalFee?: number;
    scheduledAt?: string;
  }
): Promise<DeliveryRequest> {
  const hasPromo = Boolean(draft.promoCode && draft.promoCode.trim().length > 0 && (draft.discountAmount ?? 0) > 0);
  const isScheduled = draft.deliveryType === "scheduled" && Boolean(draft.scheduledAt);
  const { promoCode, discountAmount, originalTotalFee, scheduledAt, ...restDraft } = draft;
  const coreDraft = isScheduled
    ? {
        ...restDraft,
        instructions: appendScheduledNoteToInstructions(restDraft.instructions ?? "", scheduledAt),
      }
    : restDraft;

  const payload = {
    ...coreDraft,
    ...(hasPromo ? { promoCode: promoCode!.trim().toUpperCase(), discountAmount, originalTotalFee } : {}),
    ...(isScheduled ? { scheduledAt } : {}),
  };

  let res: { ok: true; data: DeliveryRequest } | { ok: false };
  try {
    res = await apiCall<DeliveryRequest>("/deliveries/request", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    // If backend DTO rejects extra promo or scheduledAt fields (forbidNonWhitelisted), retry with core payload
    if ((hasPromo || isScheduled) && /should not exist|bad request|400/i.test(msg)) {
      res = await apiCall<DeliveryRequest>("/deliveries/request", {
        method: "POST",
        body: JSON.stringify(coreDraft),
      });
    } else {
      throw err;
    }
  }

  if (res.ok) {
    if (isScheduled && scheduledAt) {
      saveScheduledMeta([res.data.id, res.data.trackingNumber], scheduledAt);
    }
    return {
      ...res.data,
      deliveryType: isScheduled ? "scheduled" : res.data.deliveryType,
      scheduledAt: res.data.scheduledAt ?? (isScheduled ? scheduledAt : undefined),
      promoCode: res.data.promoCode ?? (hasPromo ? promoCode : undefined),
      discountAmount: res.data.discountAmount ?? (hasPromo ? discountAmount : undefined),
      originalTotalFee: res.data.originalTotalFee ?? (hasPromo ? originalTotalFee : undefined),
      totalFee:
        hasPromo && discountAmount && res.data.totalFee === originalTotalFee
          ? draft.totalFee
          : res.data.totalFee,
    };
  }

  await mockDelay(400);
  const trackingNumber = `SS-${20200 + Math.floor(Math.random() * 799)}`;
  if (isScheduled && scheduledAt) {
    saveScheduledMeta([trackingNumber], scheduledAt);
  }
  const delivery: DeliveryRequest = {
    ...coreDraft,
    ...(isScheduled ? { scheduledAt } : {}),
    ...(hasPromo ? { promoCode, discountAmount, originalTotalFee } : {}),
    id: trackingNumber,
    trackingNumber,
    status: "searching",
    createdAt: new Date().toISOString(),
  };
  return delivery;
}

export async function fetchDeliveryById(id: string): Promise<DeliveryRequest | null> {
  const res = await apiCall<DeliveryRequest>(`/deliveries/${encodeURIComponent(id)}`);
  if (res.ok) {
    const sched = resolveScheduleFields(res.data as unknown as Record<string, any>);
    return {
      ...res.data,
      deliveryType: sched.deliveryType,
      scheduledAt: sched.scheduledAt ?? res.data.scheduledAt,
    };
  }
  return null;
}

export async function getDeliveryReceiptData(idOrTracking: string): Promise<DeliveryRequest | null> {
  const byId = await fetchDeliveryById(idOrTracking);
  if (byId) return byId;
  return null;
}

export async function matchRider(delivery: DeliveryRequest): Promise<DeliveryRequest> {
  // Check backend to see if a real rider has accepted this delivery
  if (delivery.id) {
    const fetched = await fetchDeliveryById(delivery.id);
    if (fetched && fetched.status !== "searching") {
      return fetched;
    }
  }
  return delivery;
}

export async function completeDelivery(delivery: DeliveryRequest): Promise<DeliveryRequest> {
  if (delivery.id) {
    try {
      const res = await apiCall<DeliveryRequest>(
        `/deliveries/${encodeURIComponent(delivery.id)}/complete`,
        { method: "POST" }
      );
      if (res.ok) {
        return res.data;
      }
    } catch {
      // Fallback to local state transition if offline
    }
  }
  await mockDelay(500);
  return { ...delivery, status: "delivered" };
}

export async function submitRating(deliveryId: string, stars: number, comment: string): Promise<void> {
  const res = await apiCall(`/deliveries/${encodeURIComponent(deliveryId)}/rate`, {
    method: "POST",
    body: JSON.stringify({ stars, comment }),
  });
  if (res.ok) return;
  await mockDelay(500);
}

export interface OrderSummary {
  id: string;
  trackingNumber?: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  route: string;
  status: DeliveryStatusLabel | string;
  amount: number;
  baseFee?: number;
  distanceFee?: number;
  serviceFee?: number;
  surgeFee?: number;
  distanceKm?: number;
  etaMinutes?: number;
  vehicleType?: string;
  deliveryType?: "immediate" | "scheduled";
  scheduledAt?: string;
  scheduledLabel?: string;
  promoCode?: string;
  discountAmount?: number;
  paymentMethod?: string;
  deliveryOtp?: string;
  riderName?: string | null;
  customerName?: string;
  customerPhone?: string;
  when: string;
  createdAt?: string;
}
export type DeliveryStatusLabel =
  | "In transit"
  | "In Transit"
  | "Arriving"
  | "Rider Arriving"
  | "Pending"
  | "Searching Rider"
  | "Rider Accepted"
  | "Picked Up"
  | "Delivered"
  | "Cancelled";

export async function fetchCustomerOrders(): Promise<OrderSummary[]> {
  const res = await apiCall<OrderSummary[]>("/customer/orders");
  if (res.ok && Array.isArray(res.data)) {
    return res.data.map((o) => {
      const sched = resolveScheduleFields(o as unknown as Record<string, any>);
      return {
        ...o,
        trackingNumber: o.trackingNumber || o.id,
        createdAt: o.createdAt || o.when,
        deliveryType: sched.deliveryType,
        scheduledAt: sched.scheduledAt ?? o.scheduledAt,
        scheduledLabel: sched.scheduledLabel,
      };
    });
  }

  await mockDelay(350);
  return [
    {
      id: "SS-20117",
      trackingNumber: "SS-20117",
      pickupAddress: "12 Oxford Street, Osu",
      dropoffAddress: "Plot 9 Boundary Road, East Legon",
      route: "Osu → East Legon",
      status: "In transit",
      amount: 46.5,
      baseFee: 15,
      distanceFee: 29.5,
      serviceFee: 2,
      distanceKm: 11.8,
      etaMinutes: 28,
      vehicleType: "bike",
      paymentMethod: "Mobile Money",
      deliveryOtp: "4821",
      riderName: "Kwame Mensah",
      when: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    },
    {
      id: "SS-20116",
      trackingNumber: "SS-20116",
      pickupAddress: "Kaneshie Market Complex",
      dropoffAddress: "Adenta Housing Down",
      route: "Kaneshie → Adenta",
      status: "Delivered",
      amount: 35.5,
      baseFee: 15,
      distanceFee: 18.5,
      serviceFee: 2,
      distanceKm: 9.2,
      etaMinutes: 24,
      vehicleType: "bike",
      paymentMethod: "Mobile Money",
      riderName: "Yaw Darko",
      when: new Date(Date.now() - 86400000).toISOString(),
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: "SS-20115",
      trackingNumber: "SS-20115",
      pickupAddress: "Dansoman High Street",
      dropoffAddress: "Airport Residential Area",
      route: "Dansoman → Airport Res.",
      status: "Cancelled",
      amount: 27,
      baseFee: 15,
      distanceFee: 10,
      serviceFee: 2,
      distanceKm: 6.4,
      etaMinutes: 19,
      vehicleType: "bike",
      paymentMethod: "Mobile Money",
      when: new Date(Date.now() - 2 * 86400000).toISOString(),
      createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
  ];
}

export interface CustomerPaymentTxn {
  id: string;
  label: string;
  when: string;
  amount: number;
  reference?: string;
  trackingNumber?: string;
  status?: string;
  type?: "Delivery payment" | "Refund";
}

export async function fetchCustomerPayments(): Promise<CustomerPaymentTxn[]> {
  try {
    const res = await apiCall<CustomerPaymentTxn[]>("/customer/payments");
    if (res.ok && Array.isArray(res.data)) {
      return res.data;
    }
  } catch {
    // Derive directly from customer delivery orders if dedicated /customer/payments endpoint isn't present
  }

  const orders = await fetchCustomerOrders();
  return orders
    .filter((o) => Number(o.amount) > 0)
    .map((o) => ({
      id: `pay-${o.id}`,
      label: `${o.status === "Cancelled" ? "Refund / Cancelled" : "Delivery payment"} (${o.route})`,
      when: o.createdAt || o.when,
      amount: Number(o.amount) || 0,
      reference: o.trackingNumber || o.id,
      trackingNumber: o.trackingNumber || o.id,
      status: o.status === "Cancelled" ? "Refunded" : "Success",
      type: o.status === "Cancelled" ? ("Refund" as const) : ("Delivery payment" as const),
    }));
}

// ---------------------------------------------------------------------------
// Promo code catalog, validation & usage tracking
// ---------------------------------------------------------------------------

export interface PromoCodeRule {
  code: string;
  description: string;
  discountType: "percent" | "fixed";
  discountValue: number; // percentage (0-100) or fixed GH₵
  maxDiscount?: number;
  minOrderAmount?: number;
  maxUsesPerUser: number;
  expiresAt: string; // ISO date
  active: boolean;
}

export interface PromoValidationResult {
  valid: boolean;
  code: string;
  discountType?: "percent" | "fixed";
  discountValue?: number;
  discountAmount: number;
  finalTotal: number;
  label?: string;
  error?: string;
}

const PROMO_CODES_STORAGE_KEY = "swiftsend_promo_codes_v1";
const PROMO_USAGE_STORAGE_KEY = "swiftsend_promo_usage_v1";

function defaultPromoCatalog(): PromoCodeRule[] {
  const oneYearFromNow = new Date(Date.now() + 365 * 86400000).toISOString();
  const expiredDate = new Date(Date.now() - 14 * 86400000).toISOString();
  return [
    {
      code: "SWIFT20",
      description: "20% off your delivery fare",
      discountType: "percent",
      discountValue: 20,
      maxDiscount: 30,
      minOrderAmount: 10,
      maxUsesPerUser: 3,
      expiresAt: oneYearFromNow,
      active: true,
    },
    {
      code: "WELCOME10",
      description: "GH₵ 10 off your first delivery",
      discountType: "fixed",
      discountValue: 10,
      minOrderAmount: 15,
      maxUsesPerUser: 1,
      expiresAt: oneYearFromNow,
      active: true,
    },
    {
      code: "SAVE5",
      description: "GH₵ 5 instant delivery discount",
      discountType: "fixed",
      discountValue: 5,
      minOrderAmount: 10,
      maxUsesPerUser: 5,
      expiresAt: oneYearFromNow,
      active: true,
    },
    {
      code: "EXPIRED20",
      description: "Seasonal promo (expired)",
      discountType: "percent",
      discountValue: 20,
      maxUsesPerUser: 1,
      expiresAt: expiredDate,
      active: true,
    },
  ];
}

function loadPromoCatalog(): PromoCodeRule[] {
  if (typeof window === "undefined") return defaultPromoCatalog();
  try {
    const raw = localStorage.getItem(PROMO_CODES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PromoCodeRule[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const seed = defaultPromoCatalog();
  try {
    localStorage.setItem(PROMO_CODES_STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // ignore
  }
  return seed;
}

function savePromoCatalog(codes: PromoCodeRule[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PROMO_CODES_STORAGE_KEY, JSON.stringify(codes));
  } catch {
    // ignore
  }
}

function getPromoUsageMap(): Record<string, Record<string, number>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(PROMO_USAGE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Record<string, number>>) : {};
  } catch {
    return {};
  }
}

export function getUserPromoUsageCount(code: string, userId = "guest"): number {
  const usage = getPromoUsageMap();
  return usage[userId]?.[code.trim().toUpperCase()] ?? 0;
}

export function markPromoCodeUsed(code: string, userId = "guest"): void {
  const normalized = code.trim().toUpperCase();
  if (!normalized || typeof window === "undefined") return;
  const usage = getPromoUsageMap();
  const userUsage = usage[userId] ?? {};
  userUsage[normalized] = (userUsage[normalized] ?? 0) + 1;
  usage[userId] = userUsage;
  try {
    localStorage.setItem(PROMO_USAGE_STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // ignore
  }
}

export async function fetchPromoCodes(): Promise<PromoCodeRule[]> {
  try {
    const res = await apiCall<PromoCodeRule[]>("/admin/promo-codes");
    if (res.ok && Array.isArray(res.data)) {
      savePromoCatalog(res.data);
      return res.data;
    }
  } catch {
    // Backend may not implement /admin/promo-codes yet; use persisted local catalog
  }
  return loadPromoCatalog();
}

export async function createPromoCode(rule: PromoCodeRule): Promise<PromoCodeRule[]> {
  const normalized: PromoCodeRule = { ...rule, code: rule.code.trim().toUpperCase() };
  try {
    await apiCall("/admin/promo-codes", {
      method: "POST",
      body: JSON.stringify(normalized),
    });
  } catch {
    // Persist locally if endpoint is unavailable
  }
  const existing = loadPromoCatalog().filter((p) => p.code !== normalized.code);
  const next = [normalized, ...existing];
  savePromoCatalog(next);
  return next;
}

export async function deletePromoCode(code: string): Promise<PromoCodeRule[]> {
  const normalized = code.trim().toUpperCase();
  try {
    await apiCall(`/admin/promo-codes/${encodeURIComponent(normalized)}`, { method: "DELETE" });
  } catch {
    // ignore
  }
  const next = loadPromoCatalog().filter((p) => p.code !== normalized);
  savePromoCatalog(next);
  return next;
}

export async function validatePromoCode(
  rawCode: string,
  subtotal: number,
  userId = "guest"
): Promise<PromoValidationResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { valid: false, code: "", discountAmount: 0, finalTotal: subtotal, error: "Please enter a promo code." };
  }

  // Try backend validation endpoint first when available
  try {
    const res = await apiCall<PromoValidationResult>("/promo-codes/validate", {
      method: "POST",
      body: JSON.stringify({ code, subtotal }),
    });
    if (res.ok && res.data) {
      return res.data;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    // If backend explicitly rejected the code (400/409/422), surface its validation message.
    // Only fall through to local catalog on 404/501 (route not implemented) or network failure.
    if (msg && !/\((404|501)\)/.test(msg) && !/unreachable|failed to fetch/i.test(msg)) {
      return { valid: false, code, discountAmount: 0, finalTotal: subtotal, error: msg };
    }
  }

  await mockDelay(250);
  const catalog = loadPromoCatalog();
  const promo = catalog.find((p) => p.code.toUpperCase() === code);

  if (!promo || !promo.active) {
    return {
      valid: false,
      code,
      discountAmount: 0,
      finalTotal: subtotal,
      error: "Invalid promo code. Please check the code and try again.",
    };
  }

  if (promo.expiresAt && new Date(promo.expiresAt).getTime() <= Date.now()) {
    return {
      valid: false,
      code,
      discountAmount: 0,
      finalTotal: subtotal,
      error: `Promo code ${code} has expired.`,
    };
  }

  const usedCount = getUserPromoUsageCount(code, userId);
  if (promo.maxUsesPerUser > 0 && usedCount >= promo.maxUsesPerUser) {
    return {
      valid: false,
      code,
      discountAmount: 0,
      finalTotal: subtotal,
      error: `Promo code ${code} has already been used the maximum number of times.`,
    };
  }

  if (promo.minOrderAmount && subtotal < promo.minOrderAmount) {
    return {
      valid: false,
      code,
      discountAmount: 0,
      finalTotal: subtotal,
      error: `Minimum order of GH₵ ${promo.minOrderAmount.toFixed(2)} required for ${code}.`,
    };
  }

  let discountAmount =
    promo.discountType === "percent"
      ? (subtotal * promo.discountValue) / 100
      : promo.discountValue;

  if (promo.maxDiscount && discountAmount > promo.maxDiscount) {
    discountAmount = promo.maxDiscount;
  }
  discountAmount = Math.min(subtotal, Math.round(discountAmount * 100) / 100);
  const finalTotal = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);

  return {
    valid: true,
    code: promo.code,
    discountType: promo.discountType,
    discountValue: promo.discountValue,
    discountAmount,
    finalTotal,
    label:
      promo.discountType === "percent"
        ? `${promo.discountValue}% off (${promo.code})`
        : `GH₵ ${promo.discountValue.toFixed(2)} off (${promo.code})`,
  };
}

export async function initializeDeliveryPayment(
  deliveryId: string,
  callbackUrl?: string
): Promise<{ authorization_url: string; reference: string }> {
  let res: { ok: true; data: { authorization_url: string; reference: string } } | { ok: false };
  try {
    res = await apiCall<{ authorization_url: string; reference: string }>(
      "/payments/delivery/initialize",
      {
        method: "POST",
        body: JSON.stringify(callbackUrl ? { deliveryId, callbackUrl } : { deliveryId }),
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    // If window.location.origin differs from the backend's trusted FRONTEND_URL,
    // retry without callbackUrl so the backend falls back to its configured trusted origin.
    if (callbackUrl && /trusted frontend origin|callback/i.test(msg)) {
      res = await apiCall<{ authorization_url: string; reference: string }>(
        "/payments/delivery/initialize",
        {
          method: "POST",
          body: JSON.stringify({ deliveryId }),
        }
      );
    } else {
      throw err;
    }
  }
  if (res.ok) {
    return res.data;
  }
  const ref = `ss_del_${Date.now()}`;
  return {
    authorization_url: `${callbackUrl || "/customer/searching"}?reference=${ref}&status=success`,
    reference: ref,
  };
}

export async function verifyPaystackPayment(
  reference: string
): Promise<{ verified: boolean }> {
  const res = await apiCall<{ verified: boolean }>(
    `/payments/verify/${encodeURIComponent(reference)}`
  );
  if (res.ok) {
    return res.data;
  }
  return { verified: true };
}

// ---------------------------------------------------------------------------
// Rider job lifecycle
// ---------------------------------------------------------------------------

export interface IncomingRequest {
  id: string;
  trackingNumber?: string;
  status?: string;
  pickupAddress: string;
  dropoffAddress: string;
  packageType: string;
  distanceKm: number;
  pickupDistanceKm?: number;
  payout: number;
  totalFee?: number;
  customerName: string;
  customerPhone?: string;
  instructions?: string;
  deliveryType?: "immediate" | "scheduled";
  scheduledAt?: string;
  scheduledLabel?: string;
}

export interface NearbyRiderMarker {
  id: string;
  vehicleType: "bike" | "car" | "van" | "truck";
  lat: number;
  lng: number;
  distanceKm: number;
}

export async function fetchNearbyRiders(lat: number, lng: number): Promise<NearbyRiderMarker[]> {
  try {
    const res = await apiCall<NearbyRiderMarker[]>(
      `/deliveries/nearby-riders?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
    );
    if (res.ok && Array.isArray(res.data)) {
      return res.data;
    }
  } catch {
    // Return empty list if offline
  }
  return [];
}

export async function toggleRiderOnlineStatus(isOnline: boolean): Promise<void> {
  try {
    await apiCall("/rider/status", {
      method: "PATCH",
      body: JSON.stringify({ isOnline }),
    });
  } catch {
    // Non-fatal if offline
  }
}

export async function updateRiderLocation(
  lat: number,
  lng: number,
  deliveryId?: string
): Promise<void> {
  try {
    await apiCall("/rider/location", {
      method: "POST",
      body: JSON.stringify({ lat, lng, ...(deliveryId ? { deliveryId } : {}) }),
    });
  } catch {
    // Non-fatal if offline
  }
}

function normalizeIncomingRequest(job: IncomingRequest): IncomingRequest {
  const sched = resolveScheduleFields(job as unknown as Record<string, any>);
  return {
    ...job,
    deliveryType: sched.deliveryType,
    scheduledAt: sched.scheduledAt ?? job.scheduledAt,
    scheduledLabel: sched.scheduledLabel,
  };
}

export async function fetchAvailableJobs(): Promise<IncomingRequest[]> {
  const res = await apiCall<IncomingRequest[]>("/rider/available-jobs");
  if (res.ok && Array.isArray(res.data)) {
    return res.data.map(normalizeIncomingRequest);
  }
  return [];
}

export async function fetchCurrentRiderJob(): Promise<IncomingRequest | null> {
  const res = await apiCall<IncomingRequest | null>("/rider/current-job");
  if (res.ok) {
    return res.data ? normalizeIncomingRequest(res.data) : null;
  }
  return null;
}

export async function listenForRequest(): Promise<IncomingRequest | null> {
  // Check real backend queue for an actual customer delivery waiting for a rider
  try {
    const jobs = await fetchAvailableJobs();
    if (jobs.length > 0) {
      return jobs[0];
    }
  } catch {
    // Return null if network error
  }
  return null;
}

export async function acceptRequest(requestId: string): Promise<void> {
  const res = await apiCall(`/rider/jobs/${encodeURIComponent(requestId)}/accept`, {
    method: "POST",
  });
  if (res.ok) return;
  await mockDelay(400);
}

export async function confirmPickup(requestId: string): Promise<void> {
  const res = await apiCall(`/rider/jobs/${encodeURIComponent(requestId)}/pickup`, {
    method: "POST",
  });
  if (res.ok) return;
  await mockDelay(500);
}

export async function confirmDeliveryWithOtp(requestId: string, otp: string): Promise<boolean> {
  try {
    const res = await apiCall<{ success?: boolean; verified?: boolean }>(
      `/rider/jobs/${encodeURIComponent(requestId)}/complete`,
      {
        method: "POST",
        body: JSON.stringify({ otp }),
      }
    );
    if (res.ok) {
      return Boolean(res.data?.success || res.data?.verified || true);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/already completed/i.test(msg)) {
      return true;
    }
    return false;
  }
  await mockDelay(600);
  return otp.length === 4; // mock acceptance criteria
}

export interface PayoutProviderOption {
  code: string;
  name: string;
  method: "mobile_money" | "bank";
}

export const GHANA_MOMO_PROVIDERS: PayoutProviderOption[] = [
  { code: "MTN", name: "MTN Mobile Money", method: "mobile_money" },
  { code: "VOD", name: "Telecel Cash", method: "mobile_money" },
  { code: "ATL", name: "AT Money", method: "mobile_money" },
];

export const GHANA_BANK_PROVIDERS: PayoutProviderOption[] = [
  { code: "040101", name: "GCB Bank", method: "bank" },
  { code: "130101", name: "Ecobank Ghana", method: "bank" },
  { code: "030100", name: "Absa Bank Ghana", method: "bank" },
  { code: "240101", name: "Fidelity Bank Ghana", method: "bank" },
  { code: "190101", name: "Stanbic Bank Ghana", method: "bank" },
  { code: "140101", name: "CalBank", method: "bank" },
  { code: "280101", name: "Access Bank Ghana", method: "bank" },
  { code: "340101", name: "Consolidated Bank Ghana (CBG)", method: "bank" },
  { code: "120101", name: "Zenith Bank Ghana", method: "bank" },
];

export interface EarningsHistoryItem {
  id: string;
  kind?: "earning" | "withdrawal";
  reference?: string;
  label: string;
  when: string;
  amount: number;
  grossAmount?: number;
  fee?: number;
  netAmount?: number;
  status?: string;
  failureReason?: string | null;
}

export interface EarningsPeriodSummary {
  amount: number;
  trips: number;
}

export interface SavedPayoutAccount {
  method: "mobile_money" | "bank";
  providerCode: string;
  providerName: string;
  accountNumber: string;
  accountName: string;
}

export interface EarningsSummary {
  availableBalance: number;
  pendingWithdrawals: number;
  pendingWithdrawalCount: number;
  minWithdrawalAmount: number;
  withdrawalFee: number;
  today: number;
  completedToday: number;
  pendingToday: number;
  totalTrips?: number;
  rating?: number;
  onlineHours: number;
  periods?: {
    daily: EarningsPeriodSummary;
    weekly: EarningsPeriodSummary;
    monthly: EarningsPeriodSummary;
  };
  savedAccount?: SavedPayoutAccount;
  history: EarningsHistoryItem[];
}

export async function fetchEarnings(): Promise<EarningsSummary> {
  const res = await apiCall<EarningsSummary>("/rider/earnings");
  if (res.ok) {
    return {
      ...res.data,
      availableBalance: res.data.availableBalance ?? res.data.today ?? 0,
      pendingWithdrawals: res.data.pendingWithdrawals ?? 0,
      pendingWithdrawalCount: res.data.pendingWithdrawalCount ?? 0,
      minWithdrawalAmount: res.data.minWithdrawalAmount ?? 20,
      withdrawalFee: res.data.withdrawalFee ?? 1,
    };
  }
  await mockDelay(500);
  return {
    availableBalance: 84.5,
    pendingWithdrawals: 0,
    pendingWithdrawalCount: 0,
    minWithdrawalAmount: 20,
    withdrawalFee: 1,
    today: 82.0,
    completedToday: 2,
    pendingToday: 0,
    totalTrips: 11,
    rating: 4.9,
    onlineHours: 7.4,
    periods: {
      daily: { amount: 82.0, trips: 2 },
      weekly: { amount: 312.8, trips: 11 },
      monthly: { amount: 1240.0, trips: 42 },
    },
    savedAccount: {
      method: "mobile_money",
      providerCode: "MTN",
      providerName: "MTN Mobile Money",
      accountNumber: "0204451198",
      accountName: "Kwame Mensah",
    },
    history: [
      { id: "e1", kind: "earning", label: "Kaneshie → Adenta", when: new Date().toISOString(), amount: 35.5, status: "Credited" },
      { id: "e2", kind: "earning", label: "Osu → East Legon", when: new Date().toISOString(), amount: 46.5, status: "Credited" },
    ],
  };
}

export interface RequestWithdrawalInput {
  amount: number;
  method: "mobile_money" | "bank";
  providerCode: string;
  providerName: string;
  accountNumber: string;
  accountName: string;
}

export interface RiderWithdrawalResponse {
  id: string;
  reference: string;
  amount: number;
  fee: number;
  netAmount: number;
  method: "mobile_money" | "bank";
  providerCode: string;
  providerName: string;
  accountNumber: string;
  accountName: string;
  status: string;
  createdAt: string;
  availableBalance: number;
}

export async function requestRiderWithdrawal(
  input: RequestWithdrawalInput
): Promise<RiderWithdrawalResponse> {
  const res = await apiCall<RiderWithdrawalResponse>("/rider/withdrawals", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (res.ok) {
    return res.data;
  }
  throw new Error("Unable to submit withdrawal request right now.");
}

// ---------------------------------------------------------------------------
// Admin data
// ---------------------------------------------------------------------------

export interface AdminOverviewData {
  totalUsers: number;
  totalRiders: number;
  activeDeliveries: number;
  completedDeliveries: number;
  completedToday: number;
  swiftSendRevenue: number;
  deliveryRevenue: number;
  swiftSendRevenueToday: number;
  deliveryRevenueToday: number;
  revenueToday: number;
  totalRefunds: number;
  totalRiderPayouts: number;
  successfulTxCount: number;
  dailyDeliveries: number[];
  dailySeries: Array<{ label: string; count: number; deliveryRevenue: number; swiftSendRevenue: number }>;
  locationShare: Array<{ label: string; count: number; pct: number; color: string }>;
  statusBreakdown: Array<{ label: AdminDeliveryStatus; count: number; color: string }>;
}

function roundCedis(n: number): number {
  return Math.round(n * 100) / 100;
}

function isSameLocalDay(iso?: string, ref = new Date()): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

function computePlatformShareForDeliveryAmount(
  amount: number,
  settings: PlatformSettings,
  explicitPlatformFee?: number
): number {
  if (typeof explicitPlatformFee === "number" && Number.isFinite(explicitPlatformFee)) {
    return roundCedis(Math.max(0, explicitPlatformFee));
  }
  if (amount <= 0) return 0;
  const serviceFee = Math.min(amount, Math.max(0, settings.serviceFee ?? 2));
  const deliveryFee = Math.max(0, amount - serviceFee);
  const riderPct = Math.min(100, Math.max(0, settings.riderCommissionPercent ?? 80));
  const riderPayout = roundCedis((deliveryFee * riderPct) / 100);
  return roundCedis(Math.max(0, amount - riderPayout));
}

export async function fetchAdminOverview(): Promise<AdminOverviewData> {
  const [overviewRes, payments, deliveries, settings] = await Promise.all([
    apiCall<{
      kpis?: {
        totalRevenue?: number;
        swiftSendRevenue?: number;
        platformRevenue?: number;
        deliveryRevenue?: number;
        activeDeliveries?: number;
        totalDeliveries?: number;
        completedDeliveries?: number;
        totalRiders?: number;
        totalCustomers?: number;
      };
    }>("/admin/overview").catch(() => ({ ok: false as const })),
    fetchAdminPayments(),
    fetchAdminDeliveries(),
    getPlatformSettings(),
  ]);

  const deliveryFeeByTracking = new Map<string, number>();
  const deliveryFeeById = new Map<string, number>();
  deliveries.forEach((d) => {
    if (typeof d.platformFee === "number") {
      if (d.trackingNumber) deliveryFeeByTracking.set(d.trackingNumber, d.platformFee);
      deliveryFeeById.set(d.id, d.platformFee);
    }
  });

  const successfulDeliveryTxns = payments.filter(
    (p) => p.type === "Delivery payment" && p.status === "Success"
  );
  const refundTxns = payments.filter(
    (p) => p.type === "Refund" && (p.status === "Success" || p.status === "Pending")
  );
  const riderPayoutTxns = payments.filter(
    (p) => p.type === "Rider payout" && (p.status === "Success" || p.status === "Processing")
  );

  let calculatedDeliveryRevenue = 0;
  let calculatedSwiftSendRevenue = 0;
  let deliveryRevenueToday = 0;
  let swiftSendRevenueToday = 0;
  const now = new Date();

  for (const txn of successfulDeliveryTxns) {
    const linkedPlatformFee =
      txn.platformFee ??
      (txn.trackingNumber ? deliveryFeeByTracking.get(txn.trackingNumber) : undefined) ??
      (txn.deliveryId ? deliveryFeeById.get(txn.deliveryId) : undefined);

    const platformShare = computePlatformShareForDeliveryAmount(txn.amount, settings, linkedPlatformFee);
    calculatedDeliveryRevenue += txn.amount;
    calculatedSwiftSendRevenue += platformShare;

    if (isSameLocalDay(txn.createdAt, now)) {
      deliveryRevenueToday += txn.amount;
      swiftSendRevenueToday += platformShare;
    }
  }

  calculatedDeliveryRevenue = roundCedis(calculatedDeliveryRevenue);
  calculatedSwiftSendRevenue = roundCedis(calculatedSwiftSendRevenue);
  deliveryRevenueToday = roundCedis(deliveryRevenueToday);
  swiftSendRevenueToday = roundCedis(swiftSendRevenueToday);

  const totalRefunds = roundCedis(refundTxns.reduce((sum, p) => sum + (p.amount || 0), 0));
  const totalRiderPayouts = roundCedis(riderPayoutTxns.reduce((sum, p) => sum + (p.amount || 0), 0));

  const kpis = overviewRes.ok ? overviewRes.data?.kpis : undefined;
  const deliveryRevenue =
    typeof kpis?.deliveryRevenue === "number" ? roundCedis(kpis.deliveryRevenue) : calculatedDeliveryRevenue;
  const swiftSendRevenue =
    typeof kpis?.swiftSendRevenue === "number"
      ? roundCedis(kpis.swiftSendRevenue)
      : typeof kpis?.platformRevenue === "number"
      ? roundCedis(kpis.platformRevenue)
      : calculatedSwiftSendRevenue;

  // Build last-7-days chart strictly from real delivery & payment timestamps
  const dayBuckets: Array<{ label: string; key: string; count: number; deliveryRevenue: number; swiftSendRevenue: number }> = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-GB", { weekday: "short" });
    dayBuckets.push({ label, key, count: 0, deliveryRevenue: 0, swiftSendRevenue: 0 });
  }
  const bucketMap = new Map(dayBuckets.map((b) => [b.key, b]));

  for (const del of deliveries) {
    if (!del.createdAt) continue;
    const d = new Date(del.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const bucket = bucketMap.get(key);
    if (bucket) bucket.count += 1;
  }

  for (const txn of successfulDeliveryTxns) {
    if (!txn.createdAt) continue;
    const d = new Date(txn.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const bucket = bucketMap.get(key);
    if (bucket) {
      bucket.deliveryRevenue = roundCedis(bucket.deliveryRevenue + txn.amount);
      bucket.swiftSendRevenue = roundCedis(
        bucket.swiftSendRevenue + computePlatformShareForDeliveryAmount(txn.amount, settings, txn.platformFee)
      );
    }
  }

  // Location share strictly from real dropoff areas
  const areaCounts = new Map<string, number>();
  for (const del of deliveries) {
    const dest = (del.dropoffAddress || del.route.split("→")[1] || "").split(",")[0].trim();
    if (!dest) continue;
    areaCounts.set(dest, (areaCounts.get(dest) ?? 0) + 1);
  }
  const sortedAreas = [...areaCounts.entries()].sort((a, b) => b[1] - a[1]);
  const totalAreas = deliveries.length || 1;
  const palette = ["#16A34A", "#14181B", "#2563EB", "#9CA3AF"];
  const topThree = sortedAreas.slice(0, 3).map(([label, count], idx) => ({
    label,
    count,
    pct: Math.round((count / totalAreas) * 100),
    color: palette[idx],
  }));
  const otherCount = sortedAreas.slice(3).reduce((sum, [, c]) => sum + c, 0);
  const locationShare =
    otherCount > 0
      ? [
          ...topThree,
          {
            label: "Other",
            count: otherCount,
            pct: Math.max(1, 100 - topThree.reduce((s, a) => s + a.pct, 0)),
            color: palette[3],
          },
        ]
      : topThree;

  const statusCountsMap: Record<AdminDeliveryStatus, number> = {
    Delivered: 0,
    "In transit": 0,
    Arriving: 0,
    Pending: 0,
    Cancelled: 0,
  };
  for (const del of deliveries) {
    statusCountsMap[del.status] = (statusCountsMap[del.status] ?? 0) + 1;
  }
  const statusBreakdown: AdminOverviewData["statusBreakdown"] = [
    { label: "Delivered", count: statusCountsMap.Delivered, color: "#16A34A" },
    { label: "In transit", count: statusCountsMap["In transit"], color: "#2563EB" },
    { label: "Arriving", count: statusCountsMap.Arriving, color: "#7C3AED" },
    { label: "Pending", count: statusCountsMap.Pending, color: "#F5B700" },
    { label: "Cancelled", count: statusCountsMap.Cancelled, color: "#E11D2E" },
  ];

  const completedDeliveries =
    kpis?.completedDeliveries ??
    deliveries.filter((d) => d.status === "Delivered").length;
  const activeDeliveries =
    kpis?.activeDeliveries ??
    deliveries.filter((d) => d.status === "Pending" || d.status === "Arriving" || d.status === "In transit").length;
  const completedToday = deliveries.filter(
    (d) => d.status === "Delivered" && isSameLocalDay(d.createdAt, now)
  ).length;

  return {
    totalUsers: kpis?.totalCustomers ?? adminUsersDb.length,
    totalRiders: kpis?.totalRiders ?? riderDb.length,
    activeDeliveries,
    completedDeliveries: kpis?.totalDeliveries ?? completedDeliveries,
    completedToday,
    swiftSendRevenue,
    deliveryRevenue,
    swiftSendRevenueToday,
    deliveryRevenueToday,
    revenueToday: deliveryRevenue,
    totalRefunds,
    totalRiderPayouts,
    successfulTxCount: successfulDeliveryTxns.length,
    dailyDeliveries: dayBuckets.map((b) => b.count),
    dailySeries: dayBuckets,
    locationShare,
    statusBreakdown,
  };
}

export interface AdminUserRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  deliveries: number;
  joined: string;
  status: "Active" | "Suspended";
  policyAcceptances?: PolicyAcceptance[];
}

export interface AdminUserDetails {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
  customerProfile?: { walletBalance?: number | string; deliveries?: unknown[]; walletTxns?: unknown[] } | null;
  riderProfile?: {
    vehicleType?: string;
    plateNumber?: string;
    approvalStatus?: string;
    facePhotoUri?: string | null;
    documents?: Array<{ label: string; uri: string | null; expiresAt: string | null; isVerified?: boolean }>;
  } | null;
}

export async function fetchAdminUserDetails(id: string): Promise<AdminUserDetails> {
  const res = await apiCall<AdminUserDetails>(`/admin/users/${encodeURIComponent(id)}`);
  if (res.ok) return res.data;

  const row = adminUsersDb.find((user) => user.id === id);
  if (!row) throw new Error("User not found.");
  return {
    id: row.id,
    fullName: row.name,
    phone: row.phone,
    email: row.email,
    role: "customer",
    status: row.status,
    createdAt: row.joined,
    customerProfile: { deliveries: Array.from({ length: row.deliveries }) },
  };
}

let adminUsersDb: AdminUserRow[] = [
  { id: "u1", name: "Ama Owusu", phone: "+233 24 812 5567", email: "ama.owusu@email.com", deliveries: 28, joined: "Jan 2025", status: "Active" },
  { id: "u2", name: "Kofi Asante", phone: "+233 20 118 4423", email: "kofi.asante@email.com", deliveries: 14, joined: "Mar 2025", status: "Active" },
  { id: "u3", name: "Efua Boateng", phone: "+233 26 774 9931", email: "efua.boateng@email.com", deliveries: 3, joined: "Jul 2025", status: "Suspended" },
];

export async function fetchAdminUsers(): Promise<AdminUserRow[]> {
  const res = await apiCall<
    Array<{
      id: string;
      fullName: string;
      phone: string;
      email: string;
      status: "Active" | "Suspended";
      createdAt: string;
      details?: { trips?: number; policyAcceptances?: PolicyAcceptance[] } | null;
    }>
  >("/admin/users?role=customer");
  if (res.ok) {
    adminUsersDb = res.data.map((u) => ({
      id: u.id,
      name: u.fullName,
      phone: u.phone,
      email: u.email,
      deliveries: u.details?.trips ?? 0,
      joined: new Date(u.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
      status: u.status,
      policyAcceptances: u.details?.policyAcceptances ?? getPolicyAcceptances(u.id),
    }));
    return [...adminUsersDb];
  }

  await mockDelay(500);
  return [...adminUsersDb];
}

export async function createAdminUser(input: Omit<AdminUserRow, "id" | "deliveries" | "joined">): Promise<AdminUserRow> {
  const res = await apiCall<{ id: string; fullName: string; email: string; status: "Active" | "Suspended" }>(
    "/admin/users",
    {
      method: "POST",
      body: JSON.stringify({
        fullName: input.name,
        email: input.email,
        phone: input.phone,
        password: "Password1",
        role: "customer",
      }),
    }
  );
  if (res.ok) {
    const row: AdminUserRow = {
      id: res.data.id,
      name: res.data.fullName,
      phone: input.phone,
      email: res.data.email,
      deliveries: 0,
      joined: new Date().toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
      status: res.data.status,
    };
    adminUsersDb = [row, ...adminUsersDb];
    return row;
  }

  await mockDelay(500);
  const row: AdminUserRow = {
    ...input,
    id: `u${adminUsersDb.length + 1}`,
    deliveries: 0,
    joined: new Date().toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
  };
  adminUsersDb = [row, ...adminUsersDb];
  return row;
}

export async function updateAdminUser(id: string, patch: Partial<AdminUserRow>): Promise<AdminUserRow> {
  const res = await apiCall<{ id: string; fullName: string; phone: string; email: string; status: "Active" | "Suspended" }>(
    `/admin/users/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        ...(patch.name !== undefined ? { fullName: patch.name } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.email !== undefined ? { email: patch.email } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
      }),
    }
  );
  if (res.ok) {
    const existing = adminUsersDb.find((user) => user.id === id);
    const updated: AdminUserRow = {
      ...(existing ?? {
        deliveries: 0,
        joined: new Date().toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
      }),
      id: res.data.id,
      name: res.data.fullName,
      phone: res.data.phone,
      email: res.data.email,
      status: res.data.status,
    };
    adminUsersDb = adminUsersDb.map((user) => (user.id === id ? updated : user));
    return updated;
  }

  await mockDelay(450);
  adminUsersDb = adminUsersDb.map((user) => (user.id === id ? { ...user, ...patch } : user));
  const updated = adminUsersDb.find((user) => user.id === id);
  if (!updated) throw new Error("User not found.");
  return updated;
}

export async function toggleAdminUserStatus(id: string): Promise<AdminUserRow> {
  const existing = adminUsersDb.find((u) => u.id === id);
  const nextStatus = existing?.status === "Active" ? "Suspended" : "Active";
  const res = await apiCall<{ id: string; status: "Active" | "Suspended" }>(
    `/admin/users/${encodeURIComponent(id)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus }),
    }
  );
  if (res.ok) {
    adminUsersDb = adminUsersDb.map((u) =>
      u.id === id ? { ...u, status: res.data.status } : u
    );
    return adminUsersDb.find((u) => u.id === id)!;
  }

  await mockDelay(400);
  adminUsersDb = adminUsersDb.map((u) =>
    u.id === id ? { ...u, status: u.status === "Active" ? "Suspended" : "Active" } : u
  );
  return adminUsersDb.find((u) => u.id === id)!;
}

export async function deleteAdminUser(id: string): Promise<void> {
  const res = await apiCall(`/admin/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (res.ok) {
    adminUsersDb = adminUsersDb.filter((u) => u.id !== id);
    return;
  }
  await mockDelay(400);
  adminUsersDb = adminUsersDb.filter((u) => u.id !== id);
}

export type RiderApprovalStatus = "Pending" | "Approved" | "Suspended";

export interface AdminRiderRow {
  id: string;
  userId?: string;
  name: string;
  phone: string;
  email: string;
  vehicle: string;
  plateNumber: string;
  docsStatus: "Verified" | "Expired" | "Submitted";
  rating: number | "New";
  approvalStatus: RiderApprovalStatus;
  facePhotoUri: string | null;
  policyAcceptances?: PolicyAcceptance[];
}

export interface AdminRiderDetails {
  id: string;
  userId: string;
  vehicleType: string;
  plateNumber: string;
  rating: number | string;
  trips: number;
  isOnline: boolean;
  approvalStatus: RiderApprovalStatus;
  facePhotoUri: string | null;
  user: { fullName: string; phone: string; email: string; status: string; createdAt?: string };
  documents: Array<{ kind: string; label: string; uri: string | null; expiresAt: string | null; isVerified: boolean }>;
}

// Approval status lives in its own map rather than on RiderUser itself —
// it's an admin-side concern, not part of the rider's own profile shape.
const riderApprovalDb = new Map<string, RiderApprovalStatus>();

function approvalStatusFor(r: RiderUser): RiderApprovalStatus {
  return riderApprovalDb.get(r.id) ?? (r.trips > 0 ? "Approved" : "Pending");
}

function toAdminRiderRow(r: RiderUser): AdminRiderRow {
  const docsStatus = r.documents.every((d) => !d.required || (d.expiresAt && new Date(d.expiresAt) > new Date()))
    ? ("Verified" as const)
    : ("Expired" as const);
  return {
    id: r.id,
    userId: r.id,
    name: r.fullName,
    phone: r.phone,
    email: r.email,
    vehicle: `${r.vehicleType} · ${r.plateNumber}`,
    plateNumber: r.plateNumber,
    docsStatus,
    rating: r.rating || "New",
    approvalStatus: approvalStatusFor(r),
    facePhotoUri: r.facePhotoUri,
    policyAcceptances: r.policyAcceptances ?? getPolicyAcceptances(r.id),
  };
}

export async function fetchAdminRiders(): Promise<AdminRiderRow[]> {
  const res = await apiCall<
    Array<{
      id: string;
      userId: string;
      fullName: string;
      phone: string;
      email: string;
      vehicleType: string;
      plateNumber: string;
      rating: number;
      approvalStatus: RiderApprovalStatus;
      facePhotoUri: string | null;
      hasExpiredDoc: boolean;
      documents?: Array<{ isVerified?: boolean }>;
      policyAcceptances?: PolicyAcceptance[];
    }>
  >("/admin/riders");
  if (res.ok) {
    return res.data.map((r) => ({
      id: r.id,
      userId: r.userId,
      name: r.fullName,
      phone: r.phone,
      email: r.email,
      vehicle: `${r.vehicleType} · ${r.plateNumber}`,
      plateNumber: r.plateNumber,
      docsStatus: r.hasExpiredDoc
        ? "Expired"
        : r.documents?.every((d) => d.isVerified)
          ? "Verified"
          : "Submitted",
      rating: r.rating || "New",
      approvalStatus: r.approvalStatus,
      facePhotoUri: r.facePhotoUri,
      policyAcceptances: r.policyAcceptances,
    }));
  }

  await mockDelay(500);
  return riderDb.map(toAdminRiderRow);
}

export async function setRiderApproval(id: string, status: RiderApprovalStatus): Promise<AdminRiderRow> {
  const res = await apiCall(`/admin/riders/${encodeURIComponent(id)}/approval`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  if (res.ok) {
    const riders = await fetchAdminRiders();
    const updated = riders.find((r) => r.id === id);
    if (updated) return updated;
  }

  await mockDelay(450);
  const rider = riderDb.find((r) => r.id === id);
  if (!rider) throw new Error("Rider not found.");
  riderApprovalDb.set(id, status);
  return toAdminRiderRow(rider);
}

export async function fetchAdminRiderDetails(id: string): Promise<AdminRiderDetails> {
  const res = await apiCall<AdminRiderDetails>(`/admin/riders/${encodeURIComponent(id)}`);
  if (res.ok) return res.data;

  const rider = riderDb.find((item) => item.id === id);
  if (!rider) throw new Error("Rider not found.");
  return {
    id: rider.id,
    userId: rider.id,
    vehicleType: rider.vehicleType,
    plateNumber: rider.plateNumber,
    rating: rider.rating,
    trips: rider.trips,
    isOnline: rider.isOnline,
    approvalStatus: approvalStatusFor(rider),
    facePhotoUri: rider.facePhotoUri,
    user: {
      fullName: rider.fullName,
      phone: rider.phone,
      email: rider.email,
      status: "Active",
    },
    documents: rider.documents.map((document) => ({
      kind: document.kind,
      label: document.label,
      uri: document.uri,
      expiresAt: document.expiresAt,
      isVerified: false,
    })),
  };
}

export async function updateAdminRider(
  id: string,
  patch: { fullName?: string; phone?: string; email?: string; plateNumber?: string; vehicleType?: RiderUser["vehicleType"] }
): Promise<AdminRiderRow> {
  const res = await apiCall<{ id: string; userId: string; fullName: string; phone: string; email: string; plateNumber: string; vehicleType: RiderUser["vehicleType"]; approvalStatus: RiderApprovalStatus }>(
    `/admin/riders/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(patch) }
  );
  if (res.ok) {
    const updated: AdminRiderRow = {
      id: res.data.id,
      userId: res.data.userId,
      name: res.data.fullName,
      phone: res.data.phone,
      email: res.data.email,
      plateNumber: res.data.plateNumber,
      vehicle: `${res.data.vehicleType} · ${res.data.plateNumber}`,
      docsStatus: "Submitted",
      rating: "New",
      approvalStatus: res.data.approvalStatus,
      facePhotoUri: null,
    };
    return updated;
  }

  await mockDelay(450);
  riderDb = riderDb.map((rider) => (rider.id === id ? { ...rider, ...patch } : rider));
  const rider = riderDb.find((item) => item.id === id);
  if (!rider) throw new Error("Rider not found.");
  return toAdminRiderRow(rider);
}

export async function deleteAdminRider(id: string, userId?: string): Promise<void> {
  try {
    const res = await apiCall(`/admin/riders/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      riderDb = riderDb.filter((r) => r.id !== id);
      return;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (userId && /\(404\)/.test(msg)) {
      const userRes = await apiCall(`/admin/users/${encodeURIComponent(userId)}`, {
        method: "DELETE",
      });
      if (userRes.ok) {
        riderDb = riderDb.filter((r) => r.id !== id);
        return;
      }
    } else if (!/\(404\)|unreachable|failed to fetch/i.test(msg)) {
      throw err;
    }
  }
  await mockDelay(400);
  riderDb = riderDb.filter((r) => r.id !== id);
}

/** Admin can manually re-verify a rider's documents, extending every required one by a year — same effect as the rider self-resubmitting. */
export async function adminVerifyRiderDocuments(id: string): Promise<AdminRiderRow> {
  const res = await apiCall(`/admin/riders/${encodeURIComponent(id)}/verify-documents`, {
    method: "POST",
  });
  if (res.ok) {
    const riders = await fetchAdminRiders();
    const updated = riders.find((r) => r.id === id);
    if (updated) return updated;
  }

  await mockDelay(600);
  const idx = riderDb.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error("Rider not found.");
  const renewed = riderDb[idx].documents.map((d) =>
    d.required ? { ...d, expiresAt: futureDate(365), uploadedAt: new Date().toISOString() } : d
  );
  riderDb[idx] = { ...riderDb[idx], documents: renewed };
  return toAdminRiderRow(riderDb[idx]);
}

export type AdminDeliveryStatus = "Pending" | "Arriving" | "In transit" | "Delivered" | "Cancelled";

export interface AdminDeliveryRow {
  id: string;
  trackingNumber: string;
  customerName: string;
  customerPhone: string;
  route: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  rider: string;
  riderId?: string | null;
  status: AdminDeliveryStatus;
  amount: number;
  platformFee?: number;
  riderPayout?: number;
  deliveryType?: "immediate" | "scheduled";
  scheduledAt?: string;
  scheduledLabel?: string;
  createdAt?: string;
}

let adminDeliveriesDb: AdminDeliveryRow[] = [
  {
    id: "SS-20117",
    trackingNumber: "SS-20117",
    customerName: "Ama Owusu",
    customerPhone: "+233 24 812 5567",
    route: "Osu → East Legon",
    pickupAddress: "12 Oxford Street, Osu",
    dropoffAddress: "Plot 9 Boundary Road, East Legon",
    rider: "Kwame M.",
    status: "In transit",
    amount: 46.5,
    createdAt: new Date().toISOString(),
  },
  {
    id: "SS-20116",
    trackingNumber: "SS-20116",
    customerName: "Kofi Asante",
    customerPhone: "+233 20 118 4423",
    route: "Kaneshie → Adenta",
    pickupAddress: "Kaneshie Market Complex",
    dropoffAddress: "Adenta Housing Down",
    rider: "Yaw Darko",
    status: "Delivered",
    amount: 52,
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: "SS-20115",
    trackingNumber: "SS-20115",
    customerName: "Efua Boateng",
    customerPhone: "+233 26 774 9931",
    route: "Dansoman → Airport Res.",
    pickupAddress: "Dansoman High Street",
    dropoffAddress: "Airport Residential Area",
    rider: "—",
    status: "Pending",
    amount: 27,
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
];

function mapBackendDeliveryStatus(status: string): AdminDeliveryStatus {
  if (status === "delivered") return "Delivered";
  if (status === "cancelled") return "Cancelled";
  if (status === "arriving") return "Arriving";
  if (status === "pickedUp" || status === "inTransit") return "In transit";
  return "Pending";
}

function mapFrontendDeliveryStatus(status: AdminDeliveryStatus): string {
  if (status === "Delivered") return "delivered";
  if (status === "Cancelled") return "cancelled";
  if (status === "Arriving") return "arriving";
  if (status === "In transit") return "inTransit";
  return "searching";
}

export async function fetchAdminDeliveries(): Promise<AdminDeliveryRow[]> {
  const res = await apiCall<
    Array<{
      id: string;
      trackingNumber?: string;
      tracking_number?: string;
      customerName?: string;
      customerPhone?: string;
      customer?: { fullName?: string; name?: string; phone?: string } | null;
      pickupAddress: string;
      dropoffAddress: string;
      riderName?: string;
      rider?: { id?: string; name?: string; fullName?: string } | null;
      status: string;
      totalFee: number;
      platformFee?: number;
      riderPayout?: number;
      deliveryType?: "immediate" | "scheduled";
      scheduledAt?: string;
      scheduled_at?: string;
      instructions?: string;
      createdAt?: string;
    }>
  >("/admin/deliveries");
  if (res.ok) {
    adminDeliveriesDb = res.data.map((d) => {
      const trackingNumber = d.trackingNumber || d.tracking_number || d.id;
      const sched = resolveScheduleFields({ ...d, trackingNumber });
      return {
        id: d.id,
        trackingNumber,
        customerName: d.customerName || d.customer?.fullName || d.customer?.name || "—",
        customerPhone: d.customerPhone || d.customer?.phone || "—",
        route: `${(d.pickupAddress || "").split(",")[0]} → ${(d.dropoffAddress || "").split(",")[0]}`,
        pickupAddress: d.pickupAddress,
        dropoffAddress: d.dropoffAddress,
        rider: d.riderName || d.rider?.fullName || d.rider?.name || "—",
        riderId: d.rider?.id ?? null,
        status: mapBackendDeliveryStatus(d.status),
        amount: d.totalFee,
        platformFee: d.platformFee,
        riderPayout: d.riderPayout,
        deliveryType: sched.deliveryType,
        scheduledAt: sched.scheduledAt,
        scheduledLabel: sched.scheduledLabel,
        createdAt: d.createdAt,
      };
    });
    return [...adminDeliveriesDb];
  }

  await mockDelay(350);
  return [...adminDeliveriesDb];
}

export async function createAdminDelivery(input: Omit<AdminDeliveryRow, "id" | "trackingNumber"> & { trackingNumber?: string }): Promise<AdminDeliveryRow> {
  await mockDelay(400);
  const trackingNumber = input.trackingNumber || `SS-${20100 + adminDeliveriesDb.length + 10}`;
  const row: AdminDeliveryRow = {
    ...input,
    id: trackingNumber,
    trackingNumber,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  adminDeliveriesDb = [row, ...adminDeliveriesDb];
  return row;
}

export async function updateAdminDelivery(
  id: string,
  patch: { status: AdminDeliveryStatus; riderId?: string | null }
): Promise<AdminDeliveryRow> {
  const res = await apiCall(`/admin/deliveries/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: mapFrontendDeliveryStatus(patch.status),
      ...(patch.riderId !== undefined ? { riderId: patch.riderId } : {}),
    }),
  });
  if (res.ok) {
    const row = adminDeliveriesDb.find((delivery) => delivery.id === id);
    if (!row) throw new Error("Delivery not found.");
    const rider = patch.riderId
      ? riderDb.find((item) => item.id === patch.riderId)
      : undefined;
    const updated = {
      ...row,
      status: patch.status,
      ...(patch.riderId !== undefined
        ? { riderId: patch.riderId, rider: rider?.fullName ?? "—" }
        : {}),
    };
    adminDeliveriesDb = adminDeliveriesDb.map((delivery) => (delivery.id === id ? updated : delivery));
    return updated;
  }

  await mockDelay(450);
  const row = adminDeliveriesDb.find((delivery) => delivery.id === id);
  if (!row) throw new Error("Delivery not found.");
  const rider = patch.riderId ? riderDb.find((item) => item.id === patch.riderId) : undefined;
  const updated = {
    ...row,
    status: patch.status,
    ...(patch.riderId !== undefined
      ? { riderId: patch.riderId, rider: rider?.fullName ?? "—" }
      : {}),
  };
  adminDeliveriesDb = adminDeliveriesDb.map((delivery) => (delivery.id === id ? updated : delivery));
  return updated;
}

export async function cancelAdminDelivery(id: string): Promise<void> {
  const res = await apiCall(`/admin/deliveries/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (res.ok) {
    adminDeliveriesDb = adminDeliveriesDb.map((delivery) =>
      delivery.id === id ? { ...delivery, status: "Cancelled" } : delivery
    );
    return;
  }
  await mockDelay(400);
  adminDeliveriesDb = adminDeliveriesDb.map((delivery) =>
    delivery.id === id ? { ...delivery, status: "Cancelled" } : delivery
  );
}

export type PaymentStatus = "Success" | "Processing" | "Pending" | "Failed" | "Rejected";
export type PaymentType = "Delivery payment" | "Rider payout" | "Refund";

export interface AdminPaymentRow {
  id: string;
  reference: string;
  trackingNumber?: string;
  deliveryId?: string | null;
  transactionRef?: string | null;
  withdrawalId?: string;
  user: string;
  type: PaymentType;
  amount: number;
  fee?: number;
  netAmount?: number;
  platformFee?: number;
  destination?: string | null;
  failureReason?: string | null;
  status: PaymentStatus;
  createdAt?: string;
}

let adminPaymentsDb: AdminPaymentRow[] = [
  {
    id: "TXN-88213",
    reference: "SS-20117",
    trackingNumber: "SS-20117",
    deliveryId: "SS-20117",
    transactionRef: "PSK-88213",
    user: "Ama Owusu",
    type: "Delivery payment",
    amount: 46.5,
    status: "Success",
    createdAt: new Date().toISOString(),
  },
  {
    id: "TXN-88214",
    reference: "SS-20116",
    trackingNumber: "SS-20116",
    deliveryId: "SS-20116",
    transactionRef: "PSK-88214",
    user: "Kofi Asante",
    type: "Delivery payment",
    amount: 52,
    status: "Success",
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: "TXN-88212",
    reference: "WDR-88212",
    transactionRef: "WDR-88212",
    user: "Kwame Mensah",
    type: "Rider payout",
    amount: 980,
    status: "Processing",
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: "TXN-88211",
    reference: "SS-20115",
    trackingNumber: "SS-20115",
    deliveryId: "SS-20115",
    transactionRef: "PSK-88211",
    user: "Efua Boateng",
    type: "Refund",
    amount: 27,
    status: "Pending",
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
];

function mapAdminPaymentStatus(rawStatus: string): PaymentStatus {
  if (rawStatus === "Paid" || rawStatus === "Success") return "Success";
  if (rawStatus === "Processing") return "Processing";
  if (rawStatus === "Rejected") return "Rejected";
  if (rawStatus === "Failed") return "Failed";
  return "Pending";
}

export async function fetchAdminPayments(): Promise<AdminPaymentRow[]> {
  const res = await apiCall<
    Array<{
      id: string;
      withdrawalId?: string;
      purpose?: string;
      customerName: string;
      riderName?: string;
      amount: number;
      fee?: number;
      netAmount?: number;
      platformFee?: number;
      destination?: string | null;
      failureReason?: string | null;
      status: string;
      transactionRef?: string | null;
      trackingNumber?: string;
      deliveryId?: string | null;
      delivery?: { id?: string; trackingNumber?: string } | null;
      createdAt?: string;
    }>
  >("/admin/payments");
  if (res.ok) {
    // If any delivery payment lacks trackingNumber directly on the payment payload,
    // cross-reference /admin/deliveries by deliveryId so every delivery payment links via tracking number.
    const needsDeliveryLookup = res.data.some(
      (p) => p.purpose !== "rider_payout" && p.deliveryId && !p.trackingNumber && !p.delivery?.trackingNumber
    );
    const trackingByDeliveryId = new Map<string, string>();
    if (needsDeliveryLookup) {
      try {
        const deliveries = await fetchAdminDeliveries();
        deliveries.forEach((d) => {
          trackingByDeliveryId.set(d.id, d.trackingNumber);
        });
      } catch {
        // ignore
      }
    }

    adminPaymentsDb = res.data.map((p) => {
      const isRiderPayout = p.purpose === "rider_payout";
      const resolvedTracking =
        p.trackingNumber ||
        p.delivery?.trackingNumber ||
        (p.deliveryId ? trackingByDeliveryId.get(p.deliveryId) : undefined);

      return {
        id: p.id,
        reference: isRiderPayout
          ? p.transactionRef || p.id.slice(0, 10)
          : resolvedTracking || p.transactionRef || p.id.slice(0, 10),
        trackingNumber: resolvedTracking,
        deliveryId: p.deliveryId ?? p.delivery?.id ?? null,
        transactionRef: p.transactionRef ?? null,
        withdrawalId: isRiderPayout ? p.withdrawalId || p.id : undefined,
        user: isRiderPayout ? p.riderName || p.customerName : p.customerName,
        type: isRiderPayout
          ? "Rider payout"
          : p.status === "Refunded"
          ? "Refund"
          : "Delivery payment",
        amount: p.amount,
        fee: p.fee,
        netAmount: p.netAmount,
        platformFee: p.platformFee,
        destination: p.destination ?? null,
        failureReason: p.failureReason ?? null,
        status: mapAdminPaymentStatus(p.status),
        createdAt: p.createdAt,
      };
    });
    return [...adminPaymentsDb];
  }

  await mockDelay(350);
  return [...adminPaymentsDb];
}

export async function approveAdminWithdrawal(withdrawalId: string): Promise<void> {
  await apiCall(`/admin/withdrawals/${encodeURIComponent(withdrawalId)}/approve`, {
    method: "POST",
  });
}

export async function rejectAdminWithdrawal(
  withdrawalId: string,
  reason?: string
): Promise<void> {
  await apiCall(`/admin/withdrawals/${encodeURIComponent(withdrawalId)}/reject`, {
    method: "POST",
    body: JSON.stringify({ ...(reason ? { reason } : {}) }),
  });
}

export async function updateAdminPaymentStatus(id: string, status: PaymentStatus): Promise<AdminPaymentRow> {
  const backendStatus = status === "Success" ? "Paid" : status === "Failed" ? "Failed" : "Pending";
  const res = await apiCall(`/admin/payments/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status: backendStatus }),
  });
  if (res.ok) {
    adminPaymentsDb = adminPaymentsDb.map((p) => (p.id === id ? { ...p, status } : p));
    return adminPaymentsDb.find((p) => p.id === id)!;
  }

  await mockDelay(450);
  adminPaymentsDb = adminPaymentsDb.map((p) => (p.id === id ? { ...p, status } : p));
  return adminPaymentsDb.find((p) => p.id === id)!;
}

export async function deleteAdminPayment(id: string): Promise<void> {
  try {
    const res = await apiCall(`/admin/payments/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      adminPaymentsDb = adminPaymentsDb.filter((p) => p.id !== id);
      return;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!/\(404|405\)|unreachable|failed to fetch/i.test(msg)) {
      throw err;
    }
  }
  await mockDelay(400);
  adminPaymentsDb = adminPaymentsDb.filter((p) => p.id !== id);
}

// ---------------------------------------------------------------------------
// Admin team management — admins can invite/remove other admins
// ---------------------------------------------------------------------------

export interface AdminTeamRow {
  id: string;
  fullName: string;
  email: string;
}

export async function fetchAdminTeam(): Promise<AdminTeamRow[]> {
  const res = await apiCall<Array<{ id: string; fullName: string; email: string }>>("/admin/team");
  if (res.ok) {
    return res.data.map(({ id, fullName, email }) => ({ id, fullName, email }));
  }
  await mockDelay(400);
  return adminDb.map(({ id, fullName, email }) => ({ id, fullName, email }));
}

export async function inviteAdmin(input: { fullName: string; email: string; password: string }): Promise<AdminTeamRow> {
  const res = await apiCall<{ id: string; fullName: string; email: string }>("/admin/team", {
    method: "POST",
    body: JSON.stringify({
      ...input,
      phone: `020${Math.floor(1000000 + Math.random() * 9000000)}`,
    }),
  });
  if (res.ok) {
    return { id: res.data.id, fullName: res.data.fullName, email: res.data.email };
  }

  throw new Error("Admin team management requires an authenticated backend session.");
}

export async function removeAdmin(id: string): Promise<void> {
  const res = await apiCall(`/admin/team/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (res.ok) {
    adminDb = adminDb.filter((a) => a.id !== id);
    return;
  }
  await mockDelay(400);
  adminDb = adminDb.filter((a) => a.id !== id);
}

export async function fetchAdminReports() {
  const [reportsRes, payments, deliveries, settings] = await Promise.all([
    apiCall<{
      topRiders?: Array<{ name: string; trips: number; earnings?: number }>;
      topCustomers?: Array<{ name: string; deliveries: number }>;
    }>("/admin/reports").catch(() => ({ ok: false as const })),
    fetchAdminPayments(),
    fetchAdminDeliveries(),
    getPlatformSettings(),
  ]);

  // Build 6-month revenue series from actual transaction records
  const now = new Date();
  const months: Array<{ key: string; label: string; deliveryRevenue: number; swiftSendRevenue: number }> = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-GB", { month: "short" }),
      deliveryRevenue: 0,
      swiftSendRevenue: 0,
    });
  }
  const monthMap = new Map(months.map((m) => [m.key, m]));
  for (const p of payments) {
    if (p.type !== "Delivery payment" || p.status !== "Success" || !p.createdAt) continue;
    const d = new Date(p.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthMap.get(key);
    if (bucket) {
      bucket.deliveryRevenue = roundCedis(bucket.deliveryRevenue + p.amount);
      bucket.swiftSendRevenue = roundCedis(
        bucket.swiftSendRevenue + computePlatformShareForDeliveryAmount(p.amount, settings, p.platformFee)
      );
    }
  }

  // Compute top customers strictly from actual delivery records
  const customerCounts = new Map<string, number>();
  for (const del of deliveries) {
    if (!del.customerName || del.customerName === "—") continue;
    customerCounts.set(del.customerName, (customerCounts.get(del.customerName) ?? 0) + 1);
  }
  const derivedTopCustomers = [...customerCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, deliveries: count }));

  // Compute top riders from backend reports or actual deliveries
  const riderTotals = new Map<string, number>();
  for (const del of deliveries) {
    if (!del.rider || del.rider === "—" || del.status === "Cancelled") continue;
    riderTotals.set(del.rider, roundCedis((riderTotals.get(del.rider) ?? 0) + del.amount));
  }
  const derivedTopRiders = [...riderTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, amount]) => ({ name, amount }));

  const backendTopRiders =
    reportsRes.ok && Array.isArray(reportsRes.data.topRiders)
      ? reportsRes.data.topRiders.map((r) => ({
          name: r.name,
          amount: typeof r.earnings === "number" ? r.earnings : r.trips * 35,
        }))
      : derivedTopRiders;

  const backendTopCustomers =
    reportsRes.ok && Array.isArray(reportsRes.data.topCustomers)
      ? reportsRes.data.topCustomers
      : derivedTopCustomers;

  return {
    revenueTrend: months.map((m) => m.deliveryRevenue),
    monthlySeries: months,
    topRiders: backendTopRiders,
    topCustomers: backendTopCustomers,
  };
}

export type AdminNotificationSource = "customer" | "rider";
export type AdminNotificationCategory =
  | "delivery"
  | "payment"
  | "payout"
  | "rider_approval"
  | "document"
  | "sos"
  | "user";
export type AdminNotificationSeverity = "info" | "success" | "warning" | "urgent";

export interface AdminNotificationItem {
  id: string;
  source: AdminNotificationSource;
  category: AdminNotificationCategory;
  severity: AdminNotificationSeverity;
  title: string;
  message: string;
  createdAt: string;
  linkTo: string;
}

export interface RiderSosAlert {
  id: string;
  riderId: string;
  riderName: string;
  riderPhone: string;
  lat: number | null;
  lng: number | null;
  locationLabel: string | null;
  createdAt: string;
}

const SOS_STORAGE_KEY = "swiftsend:rider-sos-alerts";

export async function triggerRiderSos(
  input: Omit<RiderSosAlert, "id" | "createdAt">
): Promise<{ alert: RiderSosAlert; synced: boolean }> {
  const alert: RiderSosAlert = {
    ...input,
    id: `sos-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  let savedAlert = alert;
  let synced = false;

  try {
    const response = await apiCall<RiderSosAlert>("/rider/sos", {
      method: "POST",
      body: JSON.stringify({
        lat: input.lat,
        lng: input.lng,
        locationLabel: input.locationLabel,
      }),
    });
    if (response.ok) {
      savedAlert = response.data;
      synced = true;
    }
  } finally {
    try {
      const raw = localStorage.getItem(SOS_STORAGE_KEY);
      const existing = raw ? (JSON.parse(raw) as RiderSosAlert[]) : [];
      localStorage.setItem(SOS_STORAGE_KEY, JSON.stringify([savedAlert, ...existing].slice(0, 50)));
    } catch {
      // Keep the API result even if browser storage is unavailable.
    }
  }

  return { alert: savedAlert, synced };
}

export function fetchLocalRiderSosAlerts(): RiderSosAlert[] {
  try {
    const raw = localStorage.getItem(SOS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RiderSosAlert[]) : [];
  } catch {
    return [];
  }
}

export async function fetchAdminNotifications(): Promise<AdminNotificationItem[]> {
  const [sosRes, deliveries, payments, riders, users] = await Promise.all([
    apiCall<RiderSosAlert[]>("/admin/sos-alerts").catch(() => ({ ok: false as const })),
    fetchAdminDeliveries(),
    fetchAdminPayments(),
    fetchAdminRiders(),
    fetchAdminUsers(),
  ]);

  const items: AdminNotificationItem[] = [];
  const seen = new Set<string>();
  const push = (item: AdminNotificationItem) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };

  // Customer & Rider delivery activity
  for (const d of deliveries) {
    const when = d.createdAt || new Date().toISOString();
    if (d.status === "Pending") {
      const scheduleSuffix =
        d.deliveryType === "scheduled" && (d.scheduledLabel || d.scheduledAt)
          ? ` · Pickup: ${d.scheduledLabel || formatScheduledWindow(d.scheduledAt)}`
          : "";
      push({
        id: `del-pending-${d.id}`,
        source: "customer",
        category: "delivery",
        severity: "warning",
        title: `${d.deliveryType === "scheduled" ? "Scheduled" : "New"} Customer Delivery Request (${d.trackingNumber})`,
        message: `${d.customerName} (${d.customerPhone}) · ${d.route} · GH₵ ${d.amount.toFixed(2)}${scheduleSuffix}`,
        createdAt: when,
        linkTo: `/admin/deliveries?tracking=${encodeURIComponent(d.trackingNumber)}`,
      });
    } else if (d.status === "Cancelled") {
      push({
        id: `del-cancel-${d.id}`,
        source: "customer",
        category: "delivery",
        severity: "urgent",
        title: `Delivery Cancelled (${d.trackingNumber})`,
        message: `${d.customerName} · ${d.route} was cancelled`,
        createdAt: when,
        linkTo: `/admin/deliveries?tracking=${encodeURIComponent(d.trackingNumber)}`,
      });
    } else if (d.status === "In transit" || d.status === "Arriving") {
      push({
        id: `del-active-${d.id}-${d.status}`,
        source: "rider",
        category: "delivery",
        severity: "info",
        title: `Rider ${d.status}: ${d.trackingNumber}`,
        message: `${d.rider} is delivering for ${d.customerName} (${d.route})`,
        createdAt: when,
        linkTo: `/admin/deliveries?tracking=${encodeURIComponent(d.trackingNumber)}`,
      });
    } else if (d.status === "Delivered") {
      push({
        id: `del-done-${d.id}`,
        source: "rider",
        category: "delivery",
        severity: "success",
        title: `Delivery Completed (${d.trackingNumber})`,
        message: `${d.rider} delivered ${d.customerName}'s package (${d.route})`,
        createdAt: when,
        linkTo: `/admin/deliveries?tracking=${encodeURIComponent(d.trackingNumber)}`,
      });
    }
  }

  // Payment & Rider Payout notifications
  for (const p of payments) {
    const when = p.createdAt || new Date().toISOString();
    if (p.type === "Rider payout") {
      push({
        id: `payout-${p.id}-${p.status}`,
        source: "rider",
        category: "payout",
        severity:
          p.status === "Pending"
            ? "urgent"
            : p.status === "Failed" || p.status === "Rejected"
            ? "warning"
            : "info",
        title: `Rider Payout ${p.status} (${p.reference})`,
        message: `${p.user} · GH₵ ${p.amount.toFixed(2)}${p.destination ? ` → ${p.destination}` : ""}`,
        createdAt: when,
        linkTo: "/admin/payments",
      });
    } else if (p.type === "Refund") {
      push({
        id: `refund-${p.id}-${p.status}`,
        source: "customer",
        category: "payment",
        severity: p.status === "Pending" ? "warning" : "info",
        title: `Customer Refund ${p.status} (${p.reference})`,
        message: `${p.user} · GH₵ ${p.amount.toFixed(2)}`,
        createdAt: when,
        linkTo: "/admin/payments",
      });
    } else {
      push({
        id: `pay-${p.id}-${p.status}`,
        source: "customer",
        category: "payment",
        severity:
          p.status === "Success"
            ? "success"
            : p.status === "Failed" || p.status === "Rejected"
            ? "urgent"
            : "warning",
        title: `Customer Payment ${p.status} (${p.reference})`,
        message: `${p.user} paid GH₵ ${p.amount.toFixed(2)} for delivery ${p.reference}`,
        createdAt: when,
        linkTo: p.trackingNumber
          ? `/admin/deliveries?tracking=${encodeURIComponent(p.trackingNumber)}`
          : "/admin/payments",
      });
    }
  }

  // Rider approvals & document expiry alerts
  for (const r of riders) {
    if (r.approvalStatus === "Pending") {
      push({
        id: `rider-pending-${r.id}`,
        source: "rider",
        category: "rider_approval",
        severity: "urgent",
        title: `Rider Approval Needed: ${r.name}`,
        message: `${r.vehicle} (${r.phone}) registered and awaits admin approval`,
        createdAt: new Date().toISOString(),
        linkTo: "/admin/riders",
      });
    }
    if (r.docsStatus === "Expired" || r.docsStatus === "Submitted") {
      push({
        id: `rider-docs-${r.id}-${r.docsStatus}`,
        source: "rider",
        category: "document",
        severity: r.docsStatus === "Expired" ? "urgent" : "warning",
        title: `Rider Documents ${r.docsStatus}: ${r.name}`,
        message: `${r.name} (${r.phone}) has ${r.docsStatus.toLowerCase()} verification documents`,
        createdAt: new Date().toISOString(),
        linkTo: "/admin/riders",
      });
    }
  }

  // Customer account records
  for (const u of users) {
    if (u.status === "Suspended") {
      push({
        id: `cust-status-${u.id}-${u.status}`,
        source: "customer",
        category: "user",
        severity: "warning",
        title: `Customer Account Suspended: ${u.name}`,
        message: `${u.phone} · ${u.email}`,
        createdAt: new Date().toISOString(),
        linkTo: "/admin/users",
      });
    } else if (u.deliveries === 0) {
      push({
        id: `cust-new-${u.id}`,
        source: "customer",
        category: "user",
        severity: "info",
        title: `New Customer Registered: ${u.name}`,
        message: `${u.phone} · Joined ${u.joined}`,
        createdAt: new Date().toISOString(),
        linkTo: "/admin/users",
      });
    }
  }

  // Rider safety alerts initiated from the SOS control.
  const sosAlerts = [
    ...(sosRes.ok && Array.isArray(sosRes.data) ? sosRes.data : []),
    ...fetchLocalRiderSosAlerts(),
  ];
  for (const alert of sosAlerts) {
    const location = alert.locationLabel
      ? `${alert.locationLabel}${alert.lat !== null && alert.lng !== null ? ` (${alert.lat.toFixed(5)}, ${alert.lng.toFixed(5)})` : ""}`
      : alert.lat !== null && alert.lng !== null
      ? `${alert.lat.toFixed(5)}, ${alert.lng.toFixed(5)}`
      : "Location unavailable";
    push({
      id: alert.id,
      source: "rider",
      category: "sos",
      severity: "urgent",
      title: `SOS Alert: ${alert.riderName}`,
      message: `${alert.riderPhone} · ${location}`,
      createdAt: alert.createdAt,
      linkTo: "/admin/riders",
    });
  }

  const severityWeight: Record<AdminNotificationSeverity, number> = {
    urgent: 3,
    warning: 2,
    info: 1,
    success: 0,
  };

  return items.sort((a, b) => {
    const timeDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    if (Math.abs(timeDiff) > 60000) return timeDiff;
    return severityWeight[b.severity] - severityWeight[a.severity];
  });
}

export function emptyDocumentSet(): RiderDocument[] {
  return [
    { kind: "idFront", label: "National ID (front)", required: true, uri: null, uploadedAt: null, expiresAt: null },
    { kind: "idBack", label: "National ID (back)", required: true, uri: null, uploadedAt: null, expiresAt: null },
    { kind: "drivingLicense", label: "Driving license", required: true, uri: null, uploadedAt: null, expiresAt: null },
    { kind: "insurance", label: "Vehicle insurance", required: true, uri: null, uploadedAt: null, expiresAt: null },
    { kind: "others", label: "Other supporting document", required: false, uri: null, uploadedAt: null, expiresAt: null },
  ];
}

export type { DocumentKind };
