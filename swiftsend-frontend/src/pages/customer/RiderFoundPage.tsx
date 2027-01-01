import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/Primitives";
import { Button } from "@/components/Button";
import { MapBlock } from "@/components/MapBlock";
import { Icon } from "@/components/Icon";
import { useDelivery } from "@/context/DeliveryContext";
import { fetchOsrmRoute } from "@/services/geoService";
import * as api from "@/services/mockApi";
import { formatScheduledWindow } from "@/utils/schedule";

export const RiderFoundPage: React.FC = () => {
  const navigate = useNavigate();
  const { draft, current, setCurrent, cancelCurrentDelivery } = useDelivery();
  const [pickupEtaMin, setPickupEtaMin] = useState<number | null>(null);
  const [pickupDistKm, setPickupDistKm] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      if (!current?.id || cancelled) return;
      const fresh = await api.fetchDeliveryById(current.id);
      if (fresh && !cancelled) {
        setCurrent(fresh);
      }
    };
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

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

  useEffect(() => {
    if (!riderCoords || !pickupCoords) return;
    let cancelled = false;
    fetchOsrmRoute(riderCoords, pickupCoords).then((r) => {
      if (cancelled) return;
      setPickupDistKm(r.distanceKm);
      setPickupEtaMin(r.durationMin);
    });
    return () => {
      cancelled = true;
    };
  }, [riderCoords?.lat, riderCoords?.lng, pickupCoords?.lat, pickupCoords?.lng]);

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
    <div className="page">
      <div className="trip-split">
        <div className="trip-map-pane">
          <MapBlock
            flat
            height={250}
            pickupAddress={current?.pickupAddress || draft.pickupAddress}
            dropoffAddress={current?.dropoffAddress || draft.dropoffAddress}
            pickupCoords={pickupCoords}
            dropoffCoords={dropoffCoords}
            riderCoords={riderCoords}
            navigationMode="to_pickup"
            badge="Rider accepted · Heading to pickup"
          />
        </div>

        <div className="trip-sheet-pane" style={{ justifyContent: "center" }}>
          <div style={{ textAlign: "center", paddingTop: 6 }}>
            <div
              style={{
                width: 58,
                height: 58,
                borderRadius: 29,
                background: "#4285F4",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 8px",
                boxShadow: "0 4px 14px rgba(66,133,244,0.35)",
              }}
            >
              <Icon name="rider" size={26} color="#ffffff" />
            </div>
            <h3 style={{ fontSize: 17 }}>{current?.riderName ?? "Assigned rider"}</h3>
            {vehicleSubtitle && (
              <p className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                {vehicleSubtitle}
              </p>
            )}
          </div>

          <div style={{ margin: "14px 0" }}>
            <Card style={{ textAlign: "center", border: "1px solid rgba(66,133,244,0.25)", background: "#EFF6FF" }}>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 18, color: "#185ABC" }}>
                {pickupEtaMin != null
                  ? `Arriving at pickup in ~${pickupEtaMin} min`
                  : "Rider is on the way to pickup"}
              </div>
              <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                {pickupDistKm != null ? `${pickupDistKm} km away · ` : ""}
                Heading to {(current?.pickupAddress || draft.pickupAddress).split(",")[0]}
              </div>
              {isScheduled && scheduledAt && (
                <div className="scheduled-pill" style={{ marginTop: 8 }}>
                  <Icon name="calendar" size={12} color="var(--green-dark)" />
                  <span>Scheduled pickup: {formatScheduledWindow(scheduledAt)}</span>
                </div>
              )}
            </Card>
          </div>

          <div className="btn-row" style={{ padding: 0, marginTop: 4, marginBottom: 12 }}>
            <a
              href={current?.riderPhone ? `tel:${current.riderPhone}` : undefined}
              className="btn"
              style={{ background: "var(--green-soft)", color: "var(--green-dark)", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7 }}
            >
              <Icon name="phone" size={15} /> Call rider
            </a>
            <button
              className="btn"
              style={{ background: "#EEF0F2", color: "var(--ink)", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7 }}
              onClick={() => navigate("/customer/chat")}
            >
              <Icon name="chat" size={15} /> Message
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Button
              label="Open Live Map Tracking"
              onClick={() => navigate("/customer/tracking", { replace: true })}
            />
            <Button
              label="Cancel"
              variant="danger"
              onClick={async () => {
                await cancelCurrentDelivery();
                navigate("/customer/home", { replace: true });
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
