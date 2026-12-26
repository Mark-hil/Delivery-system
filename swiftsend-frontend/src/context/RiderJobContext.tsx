import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import * as api from "@/services/mockApi";
import { hasActiveAuthToken } from "@/services/mockApi";
import { IncomingRequest } from "@/services/mockApi";
import { detectUserLocationInGhana, isWithinGhana, reverseGeocodeGhana } from "@/services/geoService";
import { ensureNativeLocationPermission } from "@/services/nativeBridge";

export interface RiderHub {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

export const GHANA_RIDER_HUBS: RiderHub[] = [
  { id: "accra", label: "Accra (Greater Accra)", lat: 5.556, lng: -0.1826 },
  { id: "tema", label: "Tema", lat: 5.6698, lng: -0.0166 },
  { id: "kumasi", label: "Kumasi (Ashanti)", lat: 6.698, lng: -1.6231 },
  { id: "takoradi", label: "Sekondi-Takoradi", lat: 4.8845, lng: -1.7554 },
  { id: "tamale", label: "Tamale (Northern)", lat: 9.4008, lng: -0.8393 },
  { id: "cape-coast", label: "Cape Coast (Central)", lat: 5.1053, lng: -1.2466 },
  { id: "koforidua", label: "Koforidua (Eastern)", lat: 6.0941, lng: -0.2591 },
  { id: "ho", label: "Ho (Volta)", lat: 6.6108, lng: 0.4713 },
  { id: "sunyani", label: "Sunyani (Bono)", lat: 7.3399, lng: -2.3268 },
];

export interface RiderLocationState {
  lat: number;
  lng: number;
  label: string;
  source: "gps" | "hub";
}

const RIDER_HUB_STORAGE_KEY = "swiftsend_rider_hub";

interface RiderJobContextValue {
  isOnline: boolean;
  toggleOnline: () => void;
  riderLocation: RiderLocationState | null;
  setManualRiderHub: (hub: RiderHub) => Promise<void>;
  refreshGpsLocation: () => Promise<void>;
  incomingRequest: IncomingRequest | null;
  listening: boolean;
  activeJob: IncomingRequest | null;
  startListening: () => Promise<void>;
  acceptIncoming: () => Promise<void>;
  rejectIncoming: () => void;
  markPickedUp: () => Promise<void>;
  confirmDelivery: (otp: string) => Promise<boolean>;
  clearJob: () => void;
}

const RiderJobContext = createContext<RiderJobContextValue | undefined>(undefined);

function loadSavedHub(): RiderLocationState | null {
  try {
    const raw = localStorage.getItem(RIDER_HUB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RiderLocationState;
    if (typeof parsed.lat === "number" && typeof parsed.lng === "number") {
      return parsed;
    }
  } catch {
    // Ignore invalid storage
  }
  return null;
}

export const RiderJobProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { booting, session } = useAuth();
  const isAuthenticatedRider =
    !booting && session?.role === "rider" && hasActiveAuthToken();
  const [isOnline, setIsOnline] = useState(true);
  const [riderLocation, setRiderLocation] = useState<RiderLocationState | null>(() => loadSavedHub());
  const [incomingRequest, setIncomingRequest] = useState<IncomingRequest | null>(null);
  const [listening, setListening] = useState(false);
  const [activeJob, setActiveJob] = useState<IncomingRequest | null>(null);
  const [rejectedJobIds, setRejectedJobIds] = useState<Set<string>>(new Set());
  const activeJobIdRef = useRef<string | undefined>(undefined);
  activeJobIdRef.current = activeJob?.id;

  useEffect(() => {
    if (isAuthenticatedRider) return;
    setIsOnline(true);
    setIncomingRequest(null);
    setListening(false);
    setActiveJob(null);
    setRejectedJobIds(new Set<string>());
  }, [isAuthenticatedRider]);

  const refreshGpsLocation = useCallback(async () => {
<<<<<<< HEAD
    if (!isAuthenticatedRider) return;
=======
    const granted = await ensureNativeLocationPermission();
    if (!granted) return;
>>>>>>> 804c956 (feat: integrate native push notifications and account deletion functionality)
    const loc = await detectUserLocationInGhana();
    if (!loc) return;
    const next: RiderLocationState = {
      lat: loc.lat,
      lng: loc.lng,
      label: loc.address.split(",")[0] || loc.city || "Current GPS",
      source: "gps",
    };
    setRiderLocation(next);
    await api.updateRiderLocation(next.lat, next.lng, activeJobIdRef.current);
  }, [isAuthenticatedRider]);

  const setManualRiderHub = useCallback(async (hub: RiderHub) => {
    if (!isAuthenticatedRider) return;
    const next: RiderLocationState = {
      lat: hub.lat,
      lng: hub.lng,
      label: hub.label,
      source: "hub",
    };
    setRiderLocation(next);
    try {
      localStorage.setItem(RIDER_HUB_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
    await api.updateRiderLocation(hub.lat, hub.lng, activeJobIdRef.current);
  }, [isAuthenticatedRider]);

  // Rider-only status, job, and location requests must not run for guests or other roles.
  useEffect(() => {
    if (!isAuthenticatedRider) return;

    let active = true;
    void api
      .fetchCurrentRiderJob()
      .then((job) => {
        if (active && job) setActiveJob(job);
      })
      .catch((error: unknown) => {
        if (active && hasActiveAuthToken()) {
          console.error("Unable to load the rider's current job:", error);
        }
      });
    api.toggleRiderOnlineStatus(isOnline);
    if (riderLocation) {
      api.updateRiderLocation(riderLocation.lat, riderLocation.lng);
    }
    void refreshGpsLocation();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticatedRider]);

  // Real-time continuous GPS streaming via watchPosition while online
  useEffect(() => {
    if (
      !isAuthenticatedRider ||
      !isOnline ||
      typeof window === "undefined" ||
      !("geolocation" in navigator)
    ) {
      return;
    }

    let cancelled = false;
    let watchId: number | null = null;
    let lastSentAt = 0;

    ensureNativeLocationPermission().then((granted) => {
      if (cancelled || !granted) return;
      watchId = navigator.geolocation.watchPosition(
        async (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          if (!isWithinGhana(lat, lng)) return;

          const now = Date.now();
          if (now - lastSentAt < 3000) return;
          lastSentAt = now;

          const addr = await reverseGeocodeGhana(lat, lng);
          const next: RiderLocationState = {
            lat,
            lng,
            label: addr.split(",")[0] || "Live GPS",
            source: "gps",
          };
          setRiderLocation(next);
          await api.updateRiderLocation(lat, lng, activeJobIdRef.current);
        },
        () => {
          // Keep last known GPS or manual hub if watchPosition fails
        },
        {
          enableHighAccuracy: true,
          maximumAge: 3000,
          timeout: 10000,
        }
      );
    });

    return () => {
      cancelled = true;
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [isAuthenticatedRider, isOnline]);

  const toggleOnline = useCallback(() => {
    if (!isAuthenticatedRider) return;
    const next = !isOnline;
    setIsOnline(next);
    void api.toggleRiderOnlineStatus(next);
    if (next && riderLocation) {
      void api.updateRiderLocation(riderLocation.lat, riderLocation.lng, activeJobIdRef.current);
    }
  }, [isAuthenticatedRider, isOnline, riderLocation]);

  const startListening = useCallback(async () => {
    if (!isAuthenticatedRider || !isOnline || !riderLocation) return;
    setListening(true);
    try {
      const req = await api.listenForRequest();
      if (req && !rejectedJobIds.has(req.id)) {
        setIncomingRequest(req);
      }
    } catch (error) {
      if (hasActiveAuthToken()) {
        console.error("Unable to check for rider requests:", error);
      }
    } finally {
      setListening(false);
    }
  }, [isAuthenticatedRider, isOnline, riderLocation, rejectedJobIds]);

  const acceptIncoming = useCallback(async () => {
    if (!incomingRequest) return;
    await api.acceptRequest(incomingRequest.id);
    setActiveJob(incomingRequest);
    setIncomingRequest(null);
  }, [incomingRequest]);

  const rejectIncoming = useCallback(() => {
    if (incomingRequest) {
      setRejectedJobIds((prev) => new Set(prev).add(incomingRequest.id));
    }
    setIncomingRequest(null);
  }, [incomingRequest]);

  const markPickedUp = useCallback(async () => {
    if (!activeJob) return;
    await api.confirmPickup(activeJob.id);
  }, [activeJob]);

  const confirmDelivery = useCallback(
    async (otp: string) => {
      if (!activeJob) return false;
      return api.confirmDeliveryWithOtp(activeJob.id, otp);
    },
    [activeJob]
  );

  const clearJob = useCallback(() => {
    setActiveJob((prev) => {
      if (prev) {
        setRejectedJobIds((ids) => new Set(ids).add(prev.id));
      }
      return null;
    });
    setIncomingRequest(null);
  }, []);

  const value: RiderJobContextValue = {
    isOnline,
    toggleOnline,
    riderLocation,
    setManualRiderHub,
    refreshGpsLocation,
    incomingRequest,
    listening,
    activeJob,
    startListening,
    acceptIncoming,
    rejectIncoming,
    markPickedUp,
    confirmDelivery,
    clearJob,
  };

  return <RiderJobContext.Provider value={value}>{children}</RiderJobContext.Provider>;
};

export function useRiderJob(): RiderJobContextValue {
  const ctx = useContext(RiderJobContext);
  if (!ctx) throw new Error("useRiderJob must be used within a RiderJobProvider");
  return ctx;
}
