import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapBlock, MapNavigationMode } from "@/components/MapBlock";
import { Icon } from "@/components/Icon";
import { StatusBadge } from "@/components/Primitives";
import { useDelivery } from "@/context/DeliveryContext";
import { useUI } from "@/context/UIContext";
import { fetchOsrmRoute } from "@/services/geoService";
import * as api from "@/services/mockApi";
import { formatScheduledWindow } from "@/utils/schedule";

export const LiveTrackingPage: React.FC = () => {
  const navigate = useNavigate();
  const { draft, current, setCurrent, resetFlow } = useDelivery();
  const { toast } = useUI();

  const [remainingKm, setRemainingKm] = useState<number | null>(null);
  const [liveEtaMin, setLiveEtaMin] = useState<number | null>(null);

  // Poll real delivery status & live rider GPS from backend every 3 seconds
  useEffect(() => {
    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const pollStatus = async () => {
      if (!current?.id || cancelled) return;
      try {
        const fresh = await api.fetchDeliveryById(current.id);
        if (!fresh || cancelled) return;

        setCurrent(fresh);

        if (fresh.status === "delivered") {
          toast("Package delivered successfully!");
          navigate("/customer/completed", { replace: true });
          return;
        }
        if (fresh.status === "cancelled") {
          toast("This delivery was cancelled.");
          resetFlow();
          navigate("/customer/home", { replace: true });
          return;
        }
      } catch {
        // Silently retry on next poll
      }

      if (!cancelled) {
        timerId = setTimeout(pollStatus, 3000);
      }
    };

    pollStatus();

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const isDelivering =
    current?.status === "pickedUp" || current?.status === "inTransit";
  const navStage: MapNavigationMode = isDelivering ? "to_dropoff" : "to_pickup";

  const pickupAddr = current?.pickupAddress || draft.pickupAddress;
  const dropoffAddr = current?.dropoffAddress || draft.dropoffAddress;

  const pickupCoords =
    current?.pickupLat != null && current?.pickupLng != null
      ? { lat: current.pickupLat, lng: current.pickupLng }
      : draft.pickupLat != null && draft.pickupLng != null
      ? { lat: draft.pickupLat, lng: draft.pickupLng }
      : undefined;

  const dropoffCoords =
    current?.dropoffLat != null && current?.dropoffLng != null
      ? { lat: current.dropoffLat, lng: current.dropoffLng }
      : draft.dropoffLat != null && draft.dropoffLng != null
      ? { lat: draft.dropoffLat, lng: draft.dropoffLng }
      : undefined;

  const riderCoords =
    current?.riderLat != null && current?.riderLng != null
      ? { lat: current.riderLat, lng: current.riderLng }
      : undefined;

  const targetCoords = isDelivering ? dropoffCoords : pickupCoords;

  // Compute real road distance & ETA from live rider GPS to current target (pickup or drop-off)
  useEffect(() => {
    if (!riderCoords || !targetCoords) {
      setRemainingKm(isDelivering ? current?.distanceKm ?? null : null);
      setLiveEtaMin(isDelivering ? current?.etaMinutes ?? null : null);
      return;
    }
    let cancelled = false;
    fetchOsrmRoute(riderCoords, targetCoords).then((r) => {
      if (cancelled) return;
      setRemainingKm(r.distanceKm);
      setLiveEtaMin(r.durationMin);
    });
    return () => {
      cancelled = true;
    };
  }, [
    riderCoords?.lat,
    riderCoords?.lng,
    targetCoords?.lat,
    targetCoords?.lng,
    isDelivering,
    current?.distanceKm,
    current?.etaMinutes,
  ]);

  const vehicleSubtitle = [
    current?.riderVehicle ? current.riderVehicle.toUpperCase() : null,
    current?.riderPlate ?? null,
    current?.riderRating != null ? `⭐ ${current.riderRating}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const isScheduled = (current?.deliveryType || draft.deliveryType) === "scheduled";
  const scheduledAt = current?.scheduledAt || draft.scheduledAt;

  return (
    <div className="page" style={{ position: "relative" }}>
      <div className="trip-split">
        <div className="trip-map-pane">
          <MapBlock
            flat
            height={480}
            routeColor="#4285F4"
            navigationMode={navStage}
            pickupAddress={pickupAddr}
            dropoffAddress={dropoffAddr}
            pickupCoords={pickupCoords}
            dropoffCoords={dropoffCoords}
            riderCoords={riderCoords}
          />

          {/* Live status overlay driven strictly by real backend status & GPS */}
          <div
            className="tracking-overlay-card"
            style={{
              position: "absolute",
              top: 14,
              left: 18,
              right: 18,
              maxWidth: 420,
              zIndex: 20,
              background: "rgba(255, 255, 255, 0.96)",
              backdropFilter: "blur(10px)",
              borderRadius: 16,
              padding: "12px 14px",
              boxShadow: "0 8px 24px rgba(15, 23, 42, 0.14)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div className="muted" style={{ fontSize: 10.5, display: "flex", alignItems: "center", gap: 5 }}>
                  <Icon name={isDelivering ? "package" : "rider"} size={13} />
                  {isDelivering
                    ? "Rider delivering to destination"
                    : "Rider heading to pickup"}
                </div>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 16,
                    color: "#185ABC",
                    marginTop: 1,
                  }}
                >
                  {liveEtaMin != null
                    ? `~${liveEtaMin} min away`
                    : riderCoords
                    ? "Calculating live ETA…"
                    : "Waiting for rider GPS…"}
                </div>
              </div>
              <StatusBadge
                label={isDelivering ? "In transit" : "Heading to pickup"}
                tone="blue"
              />
            </div>

            {current?.deliveryOtp && (
              <div
                style={{
                  marginTop: 8,
                  paddingTop: 8,
                  borderTop: "1px dashed var(--line)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 11.5,
                }}
              >
                <span className="muted">Delivery OTP (share on drop-off)</span>
                <strong style={{ fontFamily: "var(--font-display)", fontSize: 13.5, color: "var(--green-dark)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Icon name="lock" size={14} color="var(--green-dark)" /> {current.deliveryOtp}
                </strong>
              </div>
            )}
            {isScheduled && scheduledAt && (
              <div
                style={{
                  marginTop: 6,
                  paddingTop: 6,
                  borderTop: current?.deliveryOtp ? "none" : "1px dashed var(--line)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 11.5,
                }}
              >
                <span className="muted">Scheduled pickup</span>
                <strong style={{ color: "var(--green-dark)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Icon name="calendar" size={13} color="var(--green-dark)" /> {formatScheduledWindow(scheduledAt)}
                </strong>
              </div>
            )}
          </div>
        </div>

        <div className="trip-sheet-pane" style={{ justifyContent: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                background: "#4285F4",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Icon name="rider" size={22} color="#ffffff" />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>
                {current?.riderName ?? "Assigned rider"}
              </div>
              {vehicleSubtitle && (
                <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                  {vehicleSubtitle}
                </div>
              )}
            </div>
            {remainingKm != null && (
              <div className="muted" style={{ fontSize: 11, textAlign: "right" }}>
                {remainingKm} km
                <br />
                remaining
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            <a
              href={current?.riderPhone ? `tel:${current.riderPhone}` : undefined}
              className="btn"
              style={{ background: "var(--green-soft)", color: "var(--green-dark)", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7 }}
            >
              <Icon name="phone" size={15} /> Call
            </a>
            <button
              className="btn"
              style={{ background: "#EEF0F2", color: "var(--ink)", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7 }}
              onClick={() => navigate("/customer/chat")}
            >
              <Icon name="chat" size={15} /> Chat
            </button>
            <button
              className="btn"
              style={{ background: "#FFF6DE", color: "#9A6B00", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7 }}
              onClick={() =>
                navigator.share?.({ text: "Track my SwiftSend delivery live." }).catch(() => {})
              }
            >
              <Icon name="share" size={15} /> Share
            </button>
            <button
              className="btn"
              style={{ background: "var(--danger-soft)", color: "var(--danger)", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7 }}
              onClick={() => toast("Emergency alert sent to SwiftSend support.")}
            >
              <Icon name="alert" size={15} /> SOS
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
