import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapBlock } from "@/components/MapBlock";
import { InAppNavigationModal } from "@/components/InAppNavigationModal";
import { Button } from "@/components/Button";
import { useRiderJob } from "@/context/RiderJobContext";

export const DeliveryPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeJob, riderLocation } = useRiderJob();
  const [navOpen, setNavOpen] = useState(false);

  const pickupAddr = activeJob?.pickupAddress ?? "";
  const dropoffAddr = activeJob?.dropoffAddress ?? "";
  const liveCoords = riderLocation ? { lat: riderLocation.lat, lng: riderLocation.lng } : undefined;

  return (
    <div className="page">
      <div className="trip-split">
        <div className="trip-map-pane">
          <MapBlock
            flat
            height={420}
            routeColor="#4285F4"
            pickupAddress={pickupAddr}
            dropoffAddress={dropoffAddr}
            riderCoords={liveCoords}
            navigationMode="to_dropoff"
            badge="🧭 Delivering · Live route to Drop-off"
          />
        </div>
        <div className="trip-sheet-pane" style={{ justifyContent: "center" }}>
          <h3 style={{ fontSize: 16, marginBottom: 12 }}>Active Delivery</h3>
          <Row label="Customer" value={activeJob?.customerName ?? "—"} />
          <Row label="Drop-off" value={dropoffAddr || "—"} />
          <Row
            label="GPS status"
            value={riderLocation ? `Live (${riderLocation.label})` : "Waiting for GPS…"}
          />
          <div className="btn-row" style={{ padding: 0, margin: "14px 0" }}>
            <a
              href={activeJob?.customerPhone ? `tel:${activeJob.customerPhone}` : undefined}
              className="btn"
              style={{ background: "var(--green-soft)", color: "var(--green-dark)" }}
            >
              📞 Contact
            </a>
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              className="btn"
              style={{ background: "#EFF6FF", color: "#185ABC" }}
            >
              🧭 Navigate in app
            </button>
          </div>
          <Button
            label="Complete delivery"
            onClick={() => navigate("/rider/proof-of-delivery", { replace: true })}
          />
        </div>
      </div>

      <InAppNavigationModal
        visible={navOpen}
        onClose={() => setNavOpen(false)}
        navigationMode="to_dropoff"
        pickupAddress={pickupAddr}
        dropoffAddress={dropoffAddr}
        riderCoords={liveCoords}
      />
    </div>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", fontSize: 13 }}>
    <span className="muted">{label}</span>
    <span style={{ fontWeight: 700 }}>{value}</span>
  </div>
);
