import React, { useCallback, useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import * as api from "@/services/mockApi";
import { hasActiveAuthToken } from "@/services/mockApi";
import { DocumentValidationPage } from "@/pages/rider/DocumentValidationPage";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";

function useMaintenanceMode(enabled: boolean) {
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  const checkMaintenance = useCallback(async () => {
    if (!enabled) return;
    try {
      const s = await api.getPlatformSettings();
      setMaintenanceMode(Boolean(s.maintenanceMode));
    } catch {
      // ignore network error
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    checkMaintenance();

    const unsub = api.onPlatformSettingsChange((s) => {
      setMaintenanceMode(Boolean(s.maintenanceMode));
    });

    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<api.PlatformSettings>).detail;
      if (detail && typeof detail.maintenanceMode === "boolean") {
        setMaintenanceMode(detail.maintenanceMode);
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === "swiftsend_platform_settings_v1" && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Partial<api.PlatformSettings>;
          if (typeof parsed.maintenanceMode === "boolean") {
            setMaintenanceMode(parsed.maintenanceMode);
          }
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener("swiftsend:settings-updated", onCustom);
    window.addEventListener("storage", onStorage);
    const interval = setInterval(checkMaintenance, 10000);

    return () => {
      unsub();
      window.removeEventListener("swiftsend:settings-updated", onCustom);
      window.removeEventListener("storage", onStorage);
      clearInterval(interval);
    };
  }, [enabled, checkMaintenance]);

  return { maintenanceMode, checkMaintenance };
}

/** Blocks access to auth pages (login/register/etc.) once a session exists — sends
 * the person straight into whichever app matches their role. */
export const RequireGuest: React.FC = () => {
  const { session, booting } = useAuth();
  if (booting) return <BootingScreen />;
  if (session) return <Navigate to="/" replace />;
  return <Outlet />;
};

export const RequireCustomer: React.FC = () => {
  const { session, booting, signOut } = useAuth();
  const isCustomer = Boolean(session && session.role === "customer");
  const { maintenanceMode, checkMaintenance } = useMaintenanceMode(isCustomer);

  if (booting) return <BootingScreen />;
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "customer") return <Navigate to="/" replace />;
  if (maintenanceMode) {
    return <MaintenanceScreen roleLabel="Customer" onRetry={checkMaintenance} onSignOut={signOut} />;
  }
  return <Outlet />;
};

export const RequireRider: React.FC = () => {
  const { session, booting, riderNeedsDocumentRevalidation, signOut } = useAuth();
  const isRider = Boolean(session && session.role === "rider");
  const { maintenanceMode, checkMaintenance } = useMaintenanceMode(isRider);

  if (booting) return <BootingScreen />;
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "rider") return <Navigate to="/" replace />;
  if (maintenanceMode) {
    return <MaintenanceScreen roleLabel="Rider" onRetry={checkMaintenance} onSignOut={signOut} />;
  }
  // A rider with an expired required document is hard-gated here — they cannot
  // reach the dashboard or accept jobs until they resubmit valid documents.
  if (riderNeedsDocumentRevalidation) return <DocumentValidationPage />;
  return <Outlet />;
};

export const RequireAdmin: React.FC = () => {
  const { session, booting } = useAuth();
  if (booting) return <BootingScreen />;
  if (!session || !hasActiveAuthToken()) return <Navigate to="/login" replace />;
  if (session.role !== "admin") return <Navigate to="/" replace />;
  return <Outlet />;
};

/** The "/" root route — sends an already-logged-in person to the right app, and a
 * signed-out person into the shared auth flow. */
export const RoleHome: React.FC = () => {
  const { session, booting } = useAuth();
  if (booting) return <BootingScreen />;
  if (!session) return <Navigate to="/splash" replace />;
  if (session.role === "customer") return <Navigate to="/customer/home" replace />;
  if (session.role === "rider") return <Navigate to="/rider/dashboard" replace />;
  return <Navigate to="/admin/dashboard" replace />;
};

const BootingScreen: React.FC = () => (
  <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
    <div className="spinner" />
  </div>
);
