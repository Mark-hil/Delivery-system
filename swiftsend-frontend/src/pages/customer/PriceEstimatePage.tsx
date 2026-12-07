import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TopBar } from "@/components/TopBar";
import { Card, SectionTitle } from "@/components/Primitives";
import { MapBlock } from "@/components/MapBlock";
import { Button } from "@/components/Button";
import { useDelivery } from "@/context/DeliveryContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { formatCedis } from "@/utils/formatters";

export const PriceEstimatePage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useUI();
  const { draft, estimate, loadingEstimate, fetchEstimate, confirmRequest } = useDelivery();

  const [paymentMethod, setPaymentMethod] = useState<"mobile_money" | "card">("mobile_money");
  const [submitting, setSubmitting] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);

  useEffect(() => {
    fetchEstimate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.pickupAddress, draft.dropoffAddress, draft.vehicleType, draft.pickupLat, draft.dropoffLat]);

  const handleRequest = async () => {
    if (!estimate) return;
    setSubmitting(true);
    try {
      const delivery = await confirmRequest(paymentMethod);
      if (!delivery) return;

      const callbackUrl = `${window.location.origin}/customer/searching`;
      const init = await api.initializeDeliveryPayment(delivery.id, callbackUrl);

      // If external Paystack hosted checkout URL, redirect browser
      if (
        init.authorization_url.startsWith("http") &&
        !init.authorization_url.startsWith(window.location.origin)
      ) {
        window.location.href = init.authorization_url;
        return;
      }

      // Local / Sandbox Paystack verification: settle immediately and proceed to rider search
      await api.verifyPaystackPayment(init.reference);
      toast(`Payment of ${formatCedis(estimate.totalFee)} confirmed! Dispatching rider…`);

      navigate("/customer/searching", { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to request rider";
      toast(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page flow-page">
      <div className="page-scroll">
        <TopBar title="Price estimate" />
        <div className="split-layout map-right">
          <div className="split-map">
            <MapBlock
              height={195}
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
              badge={estimate ? `${estimate.distanceKm} km · ${estimate.etaMinutes} min` : undefined}
            />
          </div>

          <div className="split-panel boxed">
            {loadingEstimate || !estimate ? (
              <div className="loading-center">
                <div className="spinner" />
                Calculating your fare…
              </div>
            ) : (
              <>
                <div className="estimate-stats-row" style={{ display: "flex", gap: 10, padding: "0 22px", marginBottom: 4 }}>
                  <Card style={{ flex: 1, textAlign: "center" }}>
                    <div className="estimate-stat-val" style={{ fontFamily: "var(--font-display)", fontSize: 16 }}>{estimate.distanceKm} km</div>
                    <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>Distance</div>
                  </Card>
                  <Card style={{ flex: 1, textAlign: "center" }}>
                    <div className="estimate-stat-val" style={{ fontFamily: "var(--font-display)", fontSize: 16 }}>{estimate.etaMinutes} min</div>
                    <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>Est. time</div>
                  </Card>
                  <Card style={{ flex: 1, textAlign: "center" }}>
                    <div className="estimate-stat-val" style={{ fontFamily: "var(--font-display)", fontSize: 16 }}>{formatCedis(estimate.totalFee)}</div>
                    <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>Est. cost</div>
                  </Card>
                </div>

                <div style={{ margin: "10px 22px 4px" }}>
                  <Card>
                    <button
                      type="button"
                      onClick={() => setShowBreakdown((v) => !v)}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        background: "none",
                        border: "none",
                        padding: 0,
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>
                          Total {formatCedis(estimate.totalFee)}
                        </span>
                        {estimate.surgeActive && (estimate.surgeFee ?? 0) > 0 && (
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: "#9A6B00",
                              background: "#FFF6DE",
                              padding: "2px 6px",
                              borderRadius: 999,
                            }}
                          >
                            ⚡ {estimate.surgeMultiplier}×
                          </span>
                        )}
                        {estimate.capped && (
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: "var(--green-dark)",
                              background: "var(--green-soft)",
                              padding: "2px 6px",
                              borderRadius: 999,
                            }}
                          >
                            Max cap
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--green-dark)" }}>
                        Fare breakdown {showBreakdown ? "▴" : "▾"}
                      </span>
                    </button>

                    {showBreakdown && (
                      <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px dashed var(--line)" }}>
                        <Row
                          label={
                            estimate.includedKm != null
                              ? `Base fee (incl. first ${estimate.includedKm} km)`
                              : "Base fee"
                          }
                          value={formatCedis(estimate.baseFee)}
                        />
                        <Row
                          label={
                            estimate.billableKm != null
                              ? estimate.billableKm > 0
                                ? `Distance (${estimate.billableKm} km extra)`
                                : "Distance (within base radius)"
                              : "Distance fee"
                          }
                          value={formatCedis(estimate.distanceFee)}
                        />
                        {estimate.surgeActive && (estimate.surgeFee ?? 0) > 0 && (
                          <Row
                            label={`⚡ Peak-hour surge (${estimate.surgeMultiplier}×)`}
                            value={formatCedis(estimate.surgeFee!)}
                          />
                        )}
                        {estimate.capped && (
                          <div
                            style={{
                              fontSize: 11.5,
                              color: "var(--green-dark)",
                              background: "var(--green-soft)",
                              padding: "4px 8px",
                              borderRadius: 8,
                              margin: "4px 0",
                              fontWeight: 600,
                            }}
                          >
                            ✓ Intra-city max fare cap applied
                          </div>
                        )}
                        <Row label="Service fee" value={formatCedis(estimate.serviceFee)} />
                        <div style={{ borderTop: "1px dashed var(--line)", margin: "6px 0" }} />
                        <Row label="Total" value={formatCedis(estimate.totalFee)} bold />
                      </div>
                    )}
                  </Card>
                </div>

                <SectionTitle title="Payment method" />
                <div style={{ margin: "0 22px", display: "flex", flexDirection: "column", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("mobile_money")}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "12px 14px",
                      borderRadius: 14,
                      border: paymentMethod === "mobile_money" ? "2px solid var(--green)" : "1px solid var(--line)",
                      background: paymentMethod === "mobile_money" ? "var(--green-soft)" : "#fff",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>
                        📱 Mobile Money / Card (Pay Direct)
                      </div>
                      <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                        Pay {formatCedis(estimate.totalFee)} directly via Paystack checkout
                      </div>
                    </div>
                    <div
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: "50%",
                        border: paymentMethod === "mobile_money" ? "5px solid var(--green)" : "2px solid #CBD5E1",
                      }}
                    />
                  </button>
                </div>

                <div className="btn-block-group" style={{ marginTop: 8 }}>
                  <Button
                    label={`Pay ${formatCedis(estimate.totalFee)} & Request rider`}
                    loading={submitting}
                    onClick={handleRequest}
                  />
                  <Button label="Cancel" variant="secondary" onClick={() => navigate(-1)} />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const Row: React.FC<{ label: string; value: string; bold?: boolean }> = ({ label, value, bold }) => (
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      padding: "5px 0",
      fontSize: bold ? 14.5 : 12.5,
      fontWeight: bold ? 700 : 500,
      color: bold ? "var(--ink)" : "var(--ink-soft)",
    }}
  >
    <span>{label}</span>
    <span>{value}</span>
  </div>
);
