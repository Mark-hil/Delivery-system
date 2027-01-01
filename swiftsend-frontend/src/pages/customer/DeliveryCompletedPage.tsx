import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { useDelivery } from "@/context/DeliveryContext";
import { useUI } from "@/context/UIContext";
import { CustomerUser } from "@/types";
import { formatCedis } from "@/utils/formatters";
import { downloadReceiptPdf } from "@/utils/pdfReceipt";
import { formatScheduledWindow } from "@/utils/schedule";

export const DeliveryCompletedPage: React.FC = () => {
  const navigate = useNavigate();
  const { session } = useAuth();
  const { draft, current, estimate, appliedPromo } = useDelivery();
  const { toast } = useUI();
  const customer = session?.user as CustomerUser | undefined;
  const [downloading, setDownloading] = useState(false);

  const trackingNumber = current?.trackingNumber || current?.id || "SS-DELIVERY";
  const baseFee = current?.baseFee ?? estimate?.baseFee ?? 15;
  const distanceFee = current?.distanceFee ?? estimate?.distanceFee ?? 0;
  const surgeFee = estimate?.surgeActive && (estimate.surgeFee ?? 0) > 0 ? (estimate.surgeFee ?? 0) : 0;
  const serviceFee = current?.serviceFee ?? estimate?.serviceFee ?? 2;
  const discountAmount =
    current?.discountAmount ?? (appliedPromo?.valid ? appliedPromo.discountAmount : 0);
  const promoCode = current?.promoCode ?? (appliedPromo?.valid ? appliedPromo.code : undefined);
  const totalPaid =
    current?.totalFee ??
    (appliedPromo?.valid ? appliedPromo.finalTotal : estimate?.totalFee ?? baseFee + distanceFee + serviceFee);

  const isScheduled = (current?.deliveryType || draft.deliveryType) === "scheduled";
  const scheduledAt = current?.scheduledAt || draft.scheduledAt;
  const scheduledPickupLabel = isScheduled && scheduledAt ? formatScheduledWindow(scheduledAt) : undefined;

  const handleDownloadReceipt = () => {
    setDownloading(true);
    try {
      const filename = downloadReceiptPdf({
        receiptNumber: `RCP-${trackingNumber.replace(/[^a-zA-Z0-9]/g, "").slice(-6) || "001"}`,
        trackingNumber,
        issuedAt: current?.createdAt ?? new Date().toISOString(),
        customerName: customer?.fullName ?? "SwiftSend Customer",
        customerPhone: customer?.phone,
        customerEmail: customer?.email,
        pickupAddress: current?.pickupAddress || draft.pickupAddress,
        dropoffAddress: current?.dropoffAddress || draft.dropoffAddress,
        vehicleType: current?.vehicleType ?? (draft.vehicleType || undefined),
        scheduledPickupLabel,
        distanceKm: current?.distanceKm ?? estimate?.distanceKm,
        etaMinutes: current?.etaMinutes ?? estimate?.etaMinutes,
        baseFee,
        distanceFee,
        surgeFee,
        serviceFee,
        promoCode,
        discountAmount,
        totalPaid,
        paymentMethod: "Mobile Money / Card (Paystack)",
        status: current?.status ?? "Delivered",
      });
      toast(`Receipt downloaded: ${filename}`);
    } catch {
      toast("Unable to generate PDF receipt. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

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
                color: "var(--green-dark)",
              }}
            >
              <Icon name="approve" size={34} color="var(--green-dark)" />
            </div>
            <h3 className="text-center" style={{ fontSize: 19 }}>Delivered successfully</h3>
            <p className="muted text-center" style={{ fontSize: 13, marginTop: 6, marginBottom: 10 }}>
              Your package arrived safely at its destination.
            </p>
            <div className="tracking-code-badge" style={{ display: "inline-block", marginBottom: 8 }}>
              Tracking #{trackingNumber}
            </div>
          </div>

          <div className="laptop-card">
            <h3 style={{ fontSize: 15, marginBottom: 10 }}>Trip summary</h3>
            <div style={{ padding: "0 4px" }}>
              <Row label="Tracking number" value={trackingNumber} />
              {scheduledPickupLabel && <Row label="Scheduled pickup" value={scheduledPickupLabel} />}
              <Row label="Time taken" value={`${current?.etaMinutes ?? estimate?.etaMinutes ?? 24} min`} />
              <Row label="Distance" value={`${current?.distanceKm ?? estimate?.distanceKm ?? 7.9} km`} />
              <Row label="Payment method" value="Mobile Money / Card" />
            </div>

            <h3 style={{ fontSize: 14, marginTop: 16, marginBottom: 8 }}>Fare breakdown</h3>
            <div style={{ padding: "0 4px" }}>
              <Row
                label={
                  estimate?.includedKm != null
                    ? `Base fee (incl. first ${estimate.includedKm} km)`
                    : "Base fee"
                }
                value={formatCedis(baseFee)}
              />
              <Row
                label={
                  estimate?.billableKm != null
                    ? estimate.billableKm > 0
                      ? `Distance (${estimate.billableKm} km extra)`
                      : "Distance (within base radius)"
                    : "Distance fee"
                }
                value={formatCedis(distanceFee)}
              />
              {surgeFee > 0 && (
                <Row
                  label={`⚡ Peak-hour surge (${estimate?.surgeMultiplier ?? 1}×)`}
                  value={formatCedis(surgeFee)}
                />
              )}
              <Row label="Service fee" value={formatCedis(serviceFee)} />
              {discountAmount > 0 && (
                <Row
                  label={`Promo discount${promoCode ? ` (${promoCode})` : ""}`}
                  value={`– ${formatCedis(discountAmount)}`}
                  highlight="var(--green-dark)"
                />
              )}
              <Row label="Total paid" value={formatCedis(totalPaid)} />
            </div>

            <div className="btn-block-group" style={{ padding: "18px 0 0" }}>
              <Button
                label="Download receipt (PDF)"
                variant="secondary"
                loading={downloading}
                onClick={handleDownloadReceipt}
              />
              <Button label="Rate rider" onClick={() => navigate("/customer/rate", { replace: true })} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Row: React.FC<{ label: string; value: string; highlight?: string }> = ({ label, value, highlight }) => (
  <div style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px dashed var(--line)", fontSize: 13 }}>
    <span className="muted">{label}</span>
    <span style={{ fontWeight: 700, color: highlight }}>{value}</span>
  </div>
);
