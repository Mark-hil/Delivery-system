import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapBlock } from "@/components/MapBlock";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useRiderJob } from "@/context/RiderJobContext";
import { useUI } from "@/context/UIContext";
import { formatCedis } from "@/utils/formatters";
import { formatScheduledWindow } from "@/utils/schedule";

export const RequestPopupPage: React.FC = () => {
  const navigate = useNavigate();
  const { incomingRequest, acceptIncoming, rejectIncoming } = useRiderJob();
  const { toast } = useUI();
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!incomingRequest) navigate("/rider/dashboard", { replace: true });
  }, [incomingRequest, navigate]);

  if (!incomingRequest) return null;

  const isScheduled = incomingRequest.deliveryType === "scheduled";
  const scheduledText =
    incomingRequest.scheduledLabel ||
    (incomingRequest.scheduledAt ? formatScheduledWindow(incomingRequest.scheduledAt) : null);

  return (
    <div className="page">
      <div className="trip-split">
        <div className="trip-map-pane">
          <div
            style={{
              position: "absolute",
              top: 14,
              left: 14,
              zIndex: 30,
            }}
          >
            <button
              type="button"
              onClick={() => {
                rejectIncoming();
                navigate("/rider/dashboard", { replace: true });
              }}
              style={{
                background: "rgba(255,255,255,0.92)",
                border: "1px solid rgba(0,0,0,0.12)",
                borderRadius: "50%",
                width: 38,
                height: 38,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                fontSize: 16,
                fontWeight: 700,
                boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
              }}
            >
              ←
            </button>
          </div>

          <MapBlock
            flat
            height={420}
            routeColor="#4285F4"
            pickupAddress={incomingRequest.pickupAddress}
            dropoffAddress={incomingRequest.dropoffAddress}
            badge={`${incomingRequest.distanceKm} km · Route preview`}
          />
        </div>

        <div className="trip-sheet-pane" style={{ justifyContent: "center" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 14,
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <div>
              <span style={{ fontWeight: 700, fontSize: 16 }}>
                {isScheduled ? "Scheduled delivery request" : "New delivery request"}
              </span>
              {isScheduled && scheduledText && (
                <div className="scheduled-pill" style={{ marginTop: 6 }}>
                  <Icon name="calendar" size={12} color="var(--green-dark)" />
                  <span>Pickup: {scheduledText}</span>
                </div>
              )}
            </div>
            <span
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 18,
                color: "var(--green-dark)",
              }}
            >
              {formatCedis(incomingRequest.payout)}
            </span>
          </div>
          {isScheduled && scheduledText && <Row label="Scheduled pickup" value={scheduledText} />}
          <Row label="Pickup" value={incomingRequest.pickupAddress} />
          {incomingRequest.pickupDistanceKm != null && (
            <Row label="Pickup distance" value={`${incomingRequest.pickupDistanceKm} km from you`} />
          )}
          <Row label="Destination" value={incomingRequest.dropoffAddress} />
          <Row label="Trip distance" value={`${incomingRequest.distanceKm} km`} />
          <Row label="Package type" value={incomingRequest.packageType} />

          <div className="btn-row" style={{ padding: 0, marginTop: 18 }}>
            <Button
              label="Reject"
              variant="danger"
              onClick={() => {
                rejectIncoming();
                navigate("/rider/dashboard", { replace: true });
              }}
            />
            <Button
              label="Accept"
              loading={accepting}
              onClick={async () => {
                setAccepting(true);
                try {
                  await acceptIncoming();
                  navigate("/rider/pickup", { replace: true });
                } catch (err: any) {
                  toast(err?.message ?? "Could not accept this delivery request.");
                  rejectIncoming();
                  navigate("/rider/dashboard", { replace: true });
                } finally {
                  setAccepting(false);
                }
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: 12.5 }}>
    <span className="muted">{label}</span>
    <span style={{ fontWeight: 600 }}>{value}</span>
  </div>
);
