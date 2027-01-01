import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapBlock } from "@/components/MapBlock";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { useRiderJob, GHANA_RIDER_HUBS } from "@/context/RiderJobContext";
import { RiderUser } from "@/types";
import * as api from "@/services/mockApi";
import { EarningsSummary } from "@/services/mockApi";
import { documentsExpiringSoon } from "@/services/notifications";
import { daysUntil, formatCedis } from "@/utils/formatters";
import { formatScheduledWindow } from "@/utils/schedule";

export const RiderDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { session } = useAuth();
  const rider = session?.user as RiderUser;
  const {
    isOnline,
    toggleOnline,
    riderLocation,
    setManualRiderHub,
    incomingRequest,
    activeJob,
    startListening,
    listening,
  } = useRiderJob();

  const [earnings, setEarnings] = useState<EarningsSummary | null>(null);

  useEffect(() => {
    api
      .fetchEarnings()
      .then(setEarnings)
      .catch(() => {});
  }, [activeJob]);

  useEffect(() => {
    if (incomingRequest) navigate("/rider/request-popup");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingRequest]);

  // If rider is online and has a known zone/GPS, periodically poll nearby matching jobs
  useEffect(() => {
    if (!isOnline || !riderLocation || incomingRequest || activeJob) return;
    startListening();
    const interval = setInterval(() => {
      startListening();
    }, 5000);
    return () => clearInterval(interval);
  }, [isOnline, riderLocation, incomingRequest, activeJob, startListening]);

  const expiringSoon = documentsExpiringSoon(rider?.documents ?? []);

  return (
    <div className="split-layout equal map-right">
      <div className="split-panel boxed">
        <div style={{ margin: "0 22px 16px", borderRadius: 20, padding: 20, background: "var(--ink)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ color: "rgba(255,255,255,0.7)", fontSize: 11.5 }}>Available balance</div>
            <button
              type="button"
              onClick={() => navigate("/rider/earnings")}
              style={{
                border: "none",
                background: "rgba(255,255,255,0.14)",
                color: "white",
                fontSize: 11,
                fontWeight: 600,
                padding: "4px 10px",
                borderRadius: 999,
                cursor: "pointer",
              }}
            >
              Withdraw →
            </button>
          </div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "white", margin: "6px 0 14px" }}>
            {formatCedis(earnings?.availableBalance ?? 0)}
          </div>
          <div style={{ display: "flex", gap: 20 }}>
            <Stat n={formatCedis(earnings?.today ?? 0)} l="Today" />
            <Stat n={String(earnings?.completedToday ?? 0)} l="Today's trips" />
            <Stat n={String(earnings?.rating || rider?.rating || "New")} l="Rating" />
          </div>
        </div>

        {expiringSoon.length > 0 && (
          <div style={{ display: "flex", gap: 10, alignItems: "center", margin: "0 22px 14px", padding: 12, borderRadius: 14, background: "var(--warning-soft)" }}>
            <Icon name="clock" size={18} color="#9A4B0A" />
            <p style={{ fontSize: 11.5, color: "#9A4B0A", lineHeight: 1.5 }}>
              {expiringSoon[0].label} expires in {daysUntil(expiringSoon[0].expiresAt!)} day
              {daysUntil(expiringSoon[0].expiresAt!) === 1 ? "" : "s"}. Renew it from your profile soon.
            </p>
          </div>
        )}

        <div style={{ display: "flex", gap: 10, alignItems: "center", margin: "0 22px 14px", padding: 12, borderRadius: 14, background: "#F0FDF4", border: "1px solid #BBF7D0" }}>
          <Icon name="shield" size={20} color="var(--green-dark)" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--green-dark)" }}>Safety &amp; trust</div>
            <div style={{ fontSize: 10.5, color: "var(--ink-soft)", marginTop: 2 }}>
              Face and required documents submitted · SOS available on every screen
            </div>
          </div>
          <button type="button" className="link-text" style={{ background: "none", border: "none", fontSize: 11 }} onClick={() => navigate("/rider/profile")}>
            View
          </button>
        </div>

        <button
          onClick={toggleOnline}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "calc(100% - 44px)",
            margin: "0 22px 16px",
            padding: 14,
            borderRadius: 16,
            background: "var(--green-soft)",
            border: "none",
          }}
        >
          <span style={{ fontWeight: 700, fontSize: 13, color: "var(--green-dark)" }}>{isOnline ? "You're online" : "You're offline"}</span>
          <span className={`switch ${isOnline ? "on" : ""}`}>
            <span className="knob" />
          </span>
        </button>

        {activeJob && (
          <div style={{ margin: "0 22px 14px", padding: 14, borderRadius: 16, background: "#EFF6FF", border: "1px solid #BFDBFE" }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: "#1E40AF", marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
              <Icon name="bolt" size={14} color="#1E40AF" /> Active Job in Progress
            </div>
            <div style={{ fontSize: 12, color: "var(--ink)", marginBottom: 8 }}>
              {activeJob.pickupAddress.split(",")[0]} → {activeJob.dropoffAddress.split(",")[0]}
            </div>
            {activeJob.deliveryType === "scheduled" && (activeJob.scheduledLabel || activeJob.scheduledAt) && (
              <div className="scheduled-inline-note" style={{ marginBottom: 8 }}>
                <Icon name="calendar" size={12} color="var(--green-dark)" />
                <span>
                  Scheduled pickup: {activeJob.scheduledLabel || formatScheduledWindow(activeJob.scheduledAt)}
                </span>
              </div>
            )}
            <button
              className="btn btn-primary"
              style={{ padding: "8px 12px", fontSize: 12 }}
              onClick={() =>
                navigate(
                  activeJob.status === "pickedUp" || activeJob.status === "inTransit"
                    ? "/rider/delivery"
                    : "/rider/pickup"
                )
              }
            >
              Continue Active Job →
            </button>
          </div>
        )}

        {/* Operating Zone / City Hub (required if browser GPS is blocked) */}
        <div
          style={{
            margin: "0 22px 14px",
            padding: "12px 14px",
            borderRadius: 14,
            background: riderLocation ? "#F8FAFC" : "var(--warning-soft)",
            border: `1px solid ${riderLocation ? "var(--line)" : "#FDBA74"}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: riderLocation ? "var(--ink)" : "#9A4B0A", display: "flex", alignItems: "center", gap: 5 }}>
              <Icon name="location" size={14} color={riderLocation ? "var(--green-dark)" : "#9A4B0A"} />
              <span>
                {riderLocation
                  ? `${riderLocation.source === "gps" ? "Live GPS" : "Operating zone"}: ${riderLocation.label}`
                  : "Select your city to receive nearby requests"}
              </span>
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
              Only pickups near your location are shown
            </div>
          </div>
          <select
            id="rider-operating-zone"
            name="riderOperatingZone"
            aria-label="Rider operating zone"
            value={
              riderLocation?.source === "hub"
                ? GHANA_RIDER_HUBS.find((h) => h.label === riderLocation.label)?.id ?? ""
                : ""
            }
            onChange={(e) => {
              const hub = GHANA_RIDER_HUBS.find((h) => h.id === e.target.value);
              if (hub) setManualRiderHub(hub);
            }}
            style={{
              padding: "6px 8px",
              borderRadius: 8,
              border: "1px solid var(--line)",
              fontSize: 11.5,
              background: "#FFFFFF",
              flexShrink: 0,
            }}
          >
            <option value="">{riderLocation ? "Switch city…" : "Choose city…"}</option>
            {GHANA_RIDER_HUBS.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>
        </div>

        <p style={{ margin: "6px 22px 10px", fontWeight: 600, fontSize: 14.5 }}>New requests</p>
        <button
          onClick={startListening}
          disabled={!isOnline || !riderLocation || listening}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            width: "calc(100% - 44px)",
            margin: "0 22px 8px",
            padding: 16,
            borderRadius: 16,
            border: `1.6px dashed ${isOnline && riderLocation ? "var(--green)" : "var(--line)"}`,
            background: "white",
            color: isOnline && riderLocation ? "var(--green-dark)" : "var(--gray)",
            fontWeight: 600,
            fontSize: 13,
          }}
        >
          {!riderLocation ? (
            "Select your city above to receive local requests"
          ) : listening ? (
            "Listening…"
          ) : isOnline ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Icon name="refresh" size={15} /> Listen for nearby delivery requests
            </span>
          ) : (
            "Go online to receive requests"
          )}
        </button>
      </div>

      <div className="split-map">
        <MapBlock
          badge={riderLocation ? `Active in ${riderLocation.label}` : "Set city zone"}
          pickupAddress={riderLocation?.label}
          pickupCoords={riderLocation ? { lat: riderLocation.lat, lng: riderLocation.lng } : undefined}
          showRoute={false}
          showNearbyRiders
          autoLocateUser
        />
      </div>
    </div>
  );
};

const Stat: React.FC<{ n: string; l: string }> = ({ n, l }) => (
  <div>
    <div style={{ fontWeight: 700, fontSize: 14, color: "white" }}>{n}</div>
    <div style={{ fontSize: 10.5, color: "rgba(255,255,255,0.65)", marginTop: 2 }}>{l}</div>
  </div>
);
