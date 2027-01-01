import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TopBar } from "@/components/TopBar";
import { Card, SectionTitle } from "@/components/Primitives";
import { Icon } from "@/components/Icon";
import { MapBlock } from "@/components/MapBlock";
import { Button } from "@/components/Button";
import { useDelivery } from "@/context/DeliveryContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { isNativeMobile, openCheckoutBrowser } from "@/services/nativeBridge";
import { formatCedis } from "@/utils/formatters";
import { formatScheduledWindow, validateScheduledAt } from "@/utils/schedule";

export const PriceEstimatePage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useUI();
  const {
    draft,
    estimate,
    loadingEstimate,
    fetchEstimate,
    confirmRequest,
    appliedPromo,
    promoError,
    validatingPromo,
    applyPromoCode,
    clearPromoCode,
  } = useDelivery();

  const [paymentMethod, setPaymentMethod] = useState<"mobile_money" | "card">("mobile_money");
  const [submitting, setSubmitting] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [promoInput, setPromoInput] = useState(draft.promoCode ?? "");

  useEffect(() => {
    if (draft.promoCode && !promoInput) {
      setPromoInput(draft.promoCode);
    }
  }, [draft.promoCode, promoInput]);

  useEffect(() => {
    fetchEstimate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.pickupAddress, draft.dropoffAddress, draft.vehicleType, draft.pickupLat, draft.dropoffLat]);

  const discountAmount = appliedPromo?.valid ? appliedPromo.discountAmount : 0;
  const finalTotal = estimate
    ? appliedPromo?.valid
      ? appliedPromo.finalTotal
      : estimate.totalFee
    : 0;

  const handleApplyPromo = async () => {
    if (!estimate) return;
    if (!promoInput.trim()) {
      clearPromoCode();
      toast("Promo code field is empty — you can proceed directly to payment.");
      return;
    }
    const res = await applyPromoCode(promoInput, estimate.totalFee);
    if (res?.valid) {
      toast(`Promo ${res.code} applied! You save ${formatCedis(res.discountAmount)}.`);
    } else if (res?.error) {
      toast(res.error);
    }
  };

  const handleRemovePromo = () => {
    clearPromoCode();
    setPromoInput("");
    toast("Promo code removed.");
  };

  const handleRequest = async () => {
    if (!estimate) return;
    if (draft.deliveryType === "scheduled") {
      const scheduleErr = validateScheduledAt(draft.scheduledAt);
      if (scheduleErr) {
        toast(scheduleErr);
        navigate("/customer/request");
        return;
      }
    }
    setSubmitting(true);
    try {
      const delivery = await confirmRequest(paymentMethod);
      if (!delivery) return;

      const apiBase =
        (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ?? "";
      const hostedOrigin = apiBase.startsWith("http")
        ? new URL(apiBase).origin
        : window.location.origin;
      const callbackUrl = isNativeMobile()
        ? `${hostedOrigin}/payment-return`
        : `${window.location.origin}/customer/searching`;
      const init = await api.initializeDeliveryPayment(delivery.id, callbackUrl);

      // If external Paystack hosted checkout URL, open in-app Capacitor Browser on mobile or redirect on web
      if (
        init.authorization_url.startsWith("http") &&
        !init.authorization_url.startsWith(window.location.origin)
      ) {
        if (isNativeMobile()) {
          await openCheckoutBrowser(init.authorization_url);
          return;
        }
        window.location.href = init.authorization_url;
        return;
      }

      // Local / Sandbox Paystack verification: settle immediately and proceed to rider search
      await api.verifyPaystackPayment(init.reference);
      toast(`Payment of ${formatCedis(finalTotal)} confirmed! Dispatching rider…`);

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
        <TopBar title="Price estimate & checkout" />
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
                    <div className="estimate-stat-val" style={{ fontFamily: "var(--font-display)", fontSize: 16, color: discountAmount > 0 ? "var(--green-dark)" : undefined }}>
                      {formatCedis(finalTotal)}
                    </div>
                    <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>
                      {discountAmount > 0 ? "Discounted total" : "Est. cost"}
                    </div>
                  </Card>
                </div>

                {draft.deliveryType === "scheduled" && draft.scheduledAt && (
                  <div className="estimate-schedule-banner">
                    <div className="estimate-schedule-left">
                      <div className="estimate-schedule-icon">
                        <Icon name="calendar" size={16} color="var(--green-dark)" />
                      </div>
                      <div>
                        <div className="estimate-schedule-kicker">Scheduled pickup</div>
                        <div className="estimate-schedule-val">
                          {formatScheduledWindow(draft.scheduledAt)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="estimate-schedule-edit"
                      onClick={() => navigate("/customer/request")}
                    >
                      Edit time
                    </button>
                  </div>
                )}

                {/* Promo Code Integration */}
                <div style={{ margin: "12px 22px 4px" }}>
                  <Card>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                      <span style={{ fontWeight: 700, fontSize: 12.5, display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <Icon name="promo" size={15} color="var(--green-dark)" /> Promo Code
                      </span>
                      {appliedPromo?.valid && (
                        <span className="badge badge-green">
                          {appliedPromo.code} · –{formatCedis(appliedPromo.discountAmount)}
                        </span>
                      )}
                    </div>

                    <div className="promo-input-row">
                      <input
                        id="promo-code"
                        name="promoCode"
                        type="text"
                        value={promoInput}
                        disabled={validatingPromo || Boolean(appliedPromo?.valid)}
                        onChange={(e) => {
                          const next = e.target.value.toUpperCase();
                          setPromoInput(next);
                          if (!next.trim()) {
                            clearPromoCode();
                          }
                        }}
                        placeholder="Optional: enter promo code (e.g. SWIFT20)"
                        className="promo-input"
                      />
                      {appliedPromo?.valid ? (
                        <button
                          type="button"
                          onClick={handleRemovePromo}
                          className="promo-action-btn remove"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={validatingPromo}
                          onClick={handleApplyPromo}
                          className="promo-action-btn apply"
                        >
                          {validatingPromo ? "Checking…" : "Apply"}
                        </button>
                      )}
                    </div>

                    {promoError && (
                      <div style={{ color: "var(--danger)", fontSize: 11.5, fontWeight: 600, marginTop: 7, display: "flex", alignItems: "center", gap: 5 }}>
                        <Icon name="alert" size={13} color="var(--danger)" /> {promoError}
                      </div>
                    )}
                    {appliedPromo?.valid && (
                      <div style={{ color: "var(--green-dark)", fontSize: 11.5, fontWeight: 600, marginTop: 7, display: "flex", alignItems: "center", gap: 5 }}>
                        <Icon name="approve" size={13} color="var(--green-dark)" /> Discount applied ({appliedPromo.label}): saving {formatCedis(appliedPromo.discountAmount)}!
                      </div>
                    )}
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
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>
                          Total {formatCedis(finalTotal)}
                        </span>
                        {discountAmount > 0 && (
                          <span className="muted" style={{ fontSize: 11.5, textDecoration: "line-through" }}>
                            {formatCedis(estimate.totalFee)}
                          </span>
                        )}
                        {estimate.surgeActive && (estimate.surgeFee ?? 0) > 0 && (
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: "#9A6B00",
                              background: "#FFF6DE",
                              padding: "2px 6px",
                              borderRadius: 999,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            <Icon name="bolt" size={11} color="#9A6B00" /> {estimate.surgeMultiplier}×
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
                        {discountAmount > 0 && (
                          <>
                            <Row label="Subtotal" value={formatCedis(estimate.totalFee)} />
                            <Row
                              label={`Promo (${appliedPromo?.code})`}
                              value={`– ${formatCedis(discountAmount)}`}
                              color="var(--green-dark)"
                            />
                          </>
                        )}
                        <div style={{ borderTop: "1px dashed var(--line)", margin: "6px 0" }} />
                        <Row label="Total to pay" value={formatCedis(finalTotal)} bold />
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
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)", display: "flex", alignItems: "center", gap: 7 }}>
                        <Icon name="smartphone" size={16} color="var(--green-dark)" /> Mobile Money / Card (Pay Direct)
                      </div>
                      <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                        Pay {formatCedis(finalTotal)} directly via Paystack checkout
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
                    label={
                      draft.deliveryType === "scheduled"
                        ? `Pay ${formatCedis(finalTotal)} & Schedule delivery`
                        : `Pay ${formatCedis(finalTotal)} & Request rider`
                    }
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

const Row: React.FC<{ label: string; value: string; bold?: boolean; color?: string }> = ({
  label,
  value,
  bold,
  color,
}) => (
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      padding: "5px 0",
      fontSize: bold ? 14.5 : 12.5,
      fontWeight: bold ? 700 : 500,
      color: color ?? (bold ? "var(--ink)" : "var(--ink-soft)"),
    }}
  >
    <span>{label}</span>
    <span>{value}</span>
  </div>
);
