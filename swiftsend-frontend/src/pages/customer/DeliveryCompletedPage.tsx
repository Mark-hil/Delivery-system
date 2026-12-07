import React from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/Button";
import { useDelivery } from "@/context/DeliveryContext";
import { formatCedis } from "@/utils/formatters";

export const DeliveryCompletedPage: React.FC = () => {
  const navigate = useNavigate();
  const { current, estimate } = useDelivery();

  return (
    <div className="page flow-page">
      <div className="page-scroll">
        <div className="laptop-two-col">
          <div className="laptop-card" style={{ textAlign: "center" }}>
            <div
              style={{
                width: 74,
                height: 74,
                borderRadius: 37,
                background: "var(--green-soft)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "18px auto 16px",
                fontSize: 34,
                color: "var(--green-dark)",
              }}
            >
              ✓
            </div>
            <h3 className="text-center" style={{ fontSize: 19 }}>Delivered successfully</h3>
            <p className="muted text-center" style={{ fontSize: 13, marginTop: 6, marginBottom: 12 }}>
              Your package arrived safely at its destination.
            </p>
          </div>

          <div className="laptop-card">
            <h3 style={{ fontSize: 15, marginBottom: 10 }}>Trip summary</h3>
            <div style={{ padding: "0 4px" }}>
              <Row label="Time taken" value={`${current?.etaMinutes ?? estimate?.etaMinutes ?? 24} min`} />
              <Row label="Distance" value={`${current?.distanceKm ?? estimate?.distanceKm ?? 7.9} km`} />
              <Row label="Payment method" value="Mobile Money" />
            </div>

            <h3 style={{ fontSize: 14, marginTop: 16, marginBottom: 8 }}>Fare breakdown</h3>
            <div style={{ padding: "0 4px" }}>
              <Row
                label={
                  estimate?.includedKm != null
                    ? `Base fee (incl. first ${estimate.includedKm} km)`
                    : "Base fee"
                }
                value={formatCedis(current?.baseFee ?? estimate?.baseFee ?? 15)}
              />
              <Row
                label={
                  estimate?.billableKm != null
                    ? estimate.billableKm > 0
                      ? `Distance (${estimate.billableKm} km extra)`
                      : "Distance (within base radius)"
                    : "Distance fee"
                }
                value={formatCedis(current?.distanceFee ?? estimate?.distanceFee ?? 0)}
              />
              {estimate?.surgeActive && (estimate.surgeFee ?? 0) > 0 && (
                <Row
                  label={`⚡ Peak-hour surge (${estimate.surgeMultiplier}×)`}
                  value={formatCedis(estimate.surgeFee!)}
                />
              )}
              <Row
                label="Service fee"
                value={formatCedis(current?.serviceFee ?? estimate?.serviceFee ?? 2)}
              />
              <Row
                label="Total paid"
                value={formatCedis(current?.totalFee ?? estimate?.totalFee ?? 46.5)}
              />
            </div>

            <div className="btn-block-group" style={{ padding: "18px 0 0" }}>
              <Button label="Download receipt" variant="secondary" onClick={() => {}} />
              <Button label="Rate rider" onClick={() => navigate("/customer/rate", { replace: true })} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px dashed var(--line)", fontSize: 13 }}>
    <span className="muted">{label}</span>
    <span style={{ fontWeight: 700 }}>{value}</span>
  </div>
);
