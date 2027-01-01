import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapBlock } from "@/components/MapBlock";
import { InAppNavigationModal } from "@/components/InAppNavigationModal";
import { Icon } from "@/components/Icon";
import { SectionTitle } from "@/components/Primitives";
import { Button } from "@/components/Button";
import { useRiderJob } from "@/context/RiderJobContext";
import { useUI } from "@/context/UIContext";
import { formatScheduledWindow } from "@/utils/schedule";

export const PickupPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeJob, markPickedUp, riderLocation } = useRiderJob();
  const { toast } = useUI();
  const [arrived, setArrived] = useState(false);
  const [loading, setLoading] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    if (activeJob?.status === "pickedUp" || activeJob?.status === "inTransit") {
      navigate("/rider/delivery", { replace: true });
    }
  }, [activeJob?.status, navigate]);

  const confirmPickedUp = async () => {
    setLoading(true);
    try {
      await markPickedUp();
      navigate("/rider/delivery", { replace: true });
    } catch (err: any) {
      toast(err?.message ?? "Could not confirm pickup.");
    } finally {
      setLoading(false);
    }
  };

  const pickupAddr = activeJob?.pickupAddress ?? "";
  const dropoffAddr = activeJob?.dropoffAddress ?? "";
  const liveCoords = riderLocation ? { lat: riderLocation.lat, lng: riderLocation.lng } : undefined;
  const scheduledText =
    activeJob?.deliveryType === "scheduled"
      ? activeJob.scheduledLabel ||
        (activeJob.scheduledAt ? formatScheduledWindow(activeJob.scheduledAt) : null)
      : null;

  return (
    <div className="page">
      <div className="trip-split">
        <div className="trip-map-pane">
          <MapBlock
            flat
            height={280}
            routeColor="#4285F4"
            pickupAddress={pickupAddr}
            dropoffAddress={dropoffAddr}
            riderCoords={liveCoords}
            navigationMode="to_pickup"
            badge={arrived ? "✅ Arrived at Pickup" : "🧭 Live route to Customer Pickup"}
          />
        </div>

        <div className="trip-sheet-pane" style={{ justifyContent: "center" }}>
          <SectionTitle title="Customer Pickup" />
          <div className="row-list-item">
            <div className="icon">{activeJob?.customerName?.slice(0, 2).toUpperCase() ?? "CU"}</div>
            <div className="meta">
              <div className="title">{activeJob?.customerName ?? "Customer"}</div>
              <div className="sub">
                {pickupAddr} · {activeJob?.packageType ?? "Package"} pickup
              </div>
              {scheduledText && (
                <div className="scheduled-inline-note">
                  <Icon name="calendar" size={12} color="var(--green-dark)" />
                  <span>Scheduled pickup: {scheduledText}</span>
                </div>
              )}
            </div>
          </div>

          <div className="btn-row" style={{ marginBottom: 14 }}>
            <a
              href={activeJob?.customerPhone ? `tel:${activeJob.customerPhone}` : undefined}
              className="btn"
              style={{ background: "var(--green-soft)", color: "var(--green-dark)" }}
            >
              📞 Call customer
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

          <div className="btn-block-group">
            <Button
              label={arrived ? "Arrived at pickup ✓" : "Arrived at pickup"}
              variant="secondary"
              onClick={() => setArrived(true)}
            />
            <Button
              label="Package picked up — Start delivery"
              onClick={confirmPickedUp}
              loading={loading}
              disabled={!arrived}
            />
          </div>
        </div>
      </div>

      <InAppNavigationModal
        visible={navOpen}
        onClose={() => setNavOpen(false)}
        navigationMode="to_pickup"
        pickupAddress={pickupAddr}
        dropoffAddress={dropoffAddr}
        riderCoords={liveCoords}
      />
    </div>
  );
};
