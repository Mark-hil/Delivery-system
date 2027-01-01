import React, { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { MapBlock } from "@/components/MapBlock";
import { useDelivery } from "@/context/DeliveryContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { formatScheduledWindow } from "@/utils/schedule";

export const SearchingRiderPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useUI();
  const { draft, current, waitForMatch, loadingMatch, cancelCurrentDelivery } = useDelivery();
  const isScheduled = (current?.deliveryType || draft.deliveryType) === "scheduled";
  const scheduledAt = current?.scheduledAt || draft.scheduledAt;
  const scheduledText = scheduledAt ? formatScheduledWindow(scheduledAt) : null;

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const ref = searchParams.get("reference") || searchParams.get("trxref");
      if (ref) {
        try {
          await api.verifyPaystackPayment(ref);
          toast("Payment verified! Dispatching nearby rider…");
        } catch {
          // Non-fatal if already verified
        }
        setSearchParams({}, { replace: true });
      }

      // Continuously poll backend for a REAL rider accepting this order
      const checkMatch = async () => {
        if (cancelled) return;
        const matched = await waitForMatch();
        if (matched && matched.status !== "searching") {
          toast(`Rider ${matched.riderName ?? "Kwame"} accepted your order!`);
          navigate("/customer/rider-found", { replace: true });
          return;
        }
        // Poll every 3 seconds while searching
        if (!cancelled) {
          timerId = setTimeout(checkMatch, 3000);
        }
      };

      let timerId = setTimeout(checkMatch, 1500);

      return () => {
        cancelled = true;
        clearTimeout(timerId);
      };
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  return (
    <div className="page">
      <div className="trip-split">
        <div className="trip-map-pane">
          <MapBlock
            flat
            height={260}
            pickupAddress={draft.pickupAddress}
            dropoffAddress={draft.dropoffAddress}
            pickupCoords={
              draft.pickupLat != null && draft.pickupLng != null
                ? { lat: draft.pickupLat, lng: draft.pickupLng }
                : undefined
            }
            dropoffCoords={
              draft.dropoffLat != null && draft.dropoffLng != null
                ? { lat: draft.dropoffLat, lng: draft.dropoffLng }
                : undefined
            }
            badge={
              isScheduled && scheduledText
                ? `Scheduled · ${scheduledText}`
                : "Searching nearby riders…"
            }
            showNearbyRiders
          />
        </div>
        <div className="trip-sheet-pane" style={{ justifyContent: "space-between", flex: 1 }}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "16px 12px" }}>
            <div className="pulse-wrap">
              <div className="pulse-ring" />
              <div className="pulse-ring delay" />
              <div className="pulse-core" />
            </div>
            {isScheduled && scheduledText && (
              <div className="scheduled-pill" style={{ marginBottom: 10 }}>
                <Icon name="calendar" size={13} color="var(--green-dark)" />
                <span>Pickup: {scheduledText}</span>
              </div>
            )}
            <h3 style={{ fontSize: 17, marginBottom: 6, textAlign: "center" }}>
              {isScheduled ? "Scheduling rider dispatch…" : "Searching nearby riders…"}
            </h3>
            <p className="muted text-center" style={{ fontSize: 13 }}>
              {isScheduled && scheduledText
                ? `Confirming a rider near ${draft.pickupAddress.split(",")[0]} for ${scheduledText}`
                : `Broadcasting your request to riders near ${draft.pickupAddress.split(",")[0]}`}
            </p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {isScheduled && (
              <Button
                label="View in My Deliveries"
                variant="secondary"
                onClick={() => navigate("/customer/orders", { replace: true })}
              />
            )}
            <Button
              label="Cancel request"
              variant="danger"
              loading={loadingMatch}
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
