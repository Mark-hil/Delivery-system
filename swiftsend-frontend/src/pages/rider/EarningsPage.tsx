import React, { useCallback, useEffect, useMemo, useState } from "react";
import { SectionTitle, StatusBadge, BadgeTone } from "@/components/Primitives";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import {
  EarningsSummary,
  GHANA_BANK_PROVIDERS,
  GHANA_MOMO_PROVIDERS,
} from "@/services/mockApi";
import { formatCedis, formatDateTime } from "@/utils/formatters";

const ranges = ["Daily", "Weekly", "Monthly"] as const;

function withdrawalBadgeTone(status?: string): BadgeTone {
  if (status === "Paid" || status === "Credited") return "green";
  if (status === "Processing") return "blue";
  if (status === "Rejected" || status === "Failed") return "red";
  return "orange";
}

export const EarningsPage: React.FC = () => {
  const { toast } = useUI();
  const [range, setRange] = useState<(typeof ranges)[number]>("Daily");
  const [data, setData] = useState<EarningsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Withdraw modal state
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [method, setMethod] = useState<"mobile_money" | "bank">("mobile_money");
  const [providerCode, setProviderCode] = useState("MTN");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadEarnings = useCallback(async () => {
    try {
      const res = await api.fetchEarnings();
      setData(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load earnings");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadEarnings();
  }, [loadEarnings]);

  const providers = method === "mobile_money" ? GHANA_MOMO_PROVIDERS : GHANA_BANK_PROVIDERS;
  const selectedProvider = useMemo(
    () => providers.find((p) => p.code === providerCode) ?? providers[0],
    [providers, providerCode]
  );

  const openWithdrawModal = () => {
    if (!data) return;
    const saved = data.savedAccount;
    const initialMethod = saved?.method ?? "mobile_money";
    const list = initialMethod === "mobile_money" ? GHANA_MOMO_PROVIDERS : GHANA_BANK_PROVIDERS;
    const matched = list.find((p) => p.code === saved?.providerCode) ?? list[0];

    setMethod(initialMethod);
    setProviderCode(matched.code);
    setAccountNumber(saved?.accountNumber ?? "");
    setAccountName(saved?.accountName ?? "");
    const suggested = Math.min(
      data.availableBalance,
      Math.max(data.minWithdrawalAmount, Math.min(50, data.availableBalance))
    );
    setAmountInput(suggested >= data.minWithdrawalAmount ? suggested.toFixed(2) : "");
    setFormError(null);
    setWithdrawOpen(true);
  };

  const handleMethodSwitch = (nextMethod: "mobile_money" | "bank") => {
    setMethod(nextMethod);
    const list = nextMethod === "mobile_money" ? GHANA_MOMO_PROVIDERS : GHANA_BANK_PROVIDERS;
    if (data?.savedAccount?.method === nextMethod) {
      setProviderCode(data.savedAccount.providerCode);
      setAccountNumber(data.savedAccount.accountNumber);
    } else {
      setProviderCode(list[0].code);
      if (nextMethod === "bank" && data?.savedAccount?.method === "mobile_money") {
        setAccountNumber("");
      } else if (nextMethod === "mobile_money" && data?.savedAccount?.method === "mobile_money") {
        setAccountNumber(data.savedAccount.accountNumber);
      }
    }
  };

  const periodStats = useMemo(() => {
    if (!data) return { amount: 0, trips: 0 };
    if (range === "Weekly" && data.periods?.weekly) return data.periods.weekly;
    if (range === "Monthly" && data.periods?.monthly) return data.periods.monthly;
    if (data.periods?.daily) return data.periods.daily;
    return { amount: data.today, trips: data.completedToday };
  }, [data, range]);

  const minAmount = data?.minWithdrawalAmount ?? 20;
  const feeAmount = data?.withdrawalFee ?? 1;
  const availableBalance = data?.availableBalance ?? 0;
  const parsedAmount = Number(amountInput);
  const validNumericAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
  const netReceive = Math.max(0, Math.round((validNumericAmount - feeAmount) * 100) / 100);
  const canOpenWithdraw = availableBalance >= minAmount;

  const submitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!Number.isFinite(parsedAmount) || parsedAmount < minAmount) {
      setFormError(`Minimum withdrawal amount is ${formatCedis(minAmount)}.`);
      return;
    }
    if (parsedAmount > availableBalance) {
      setFormError(`Amount exceeds your withdrawable balance (${formatCedis(availableBalance)}).`);
      return;
    }
    if (!accountNumber.trim()) {
      setFormError(
        method === "mobile_money"
          ? "Enter your 10-digit Ghana Mobile Money number."
          : "Enter your bank account number."
      );
      return;
    }
    if (accountName.trim().length < 2) {
      setFormError("Enter the registered account holder name.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.requestRiderWithdrawal({
        amount: Math.round(parsedAmount * 100) / 100,
        method,
        providerCode: selectedProvider.code,
        providerName: selectedProvider.name,
        accountNumber: accountNumber.trim(),
        accountName: accountName.trim(),
      });
      toast(
        `Withdrawal ${result.reference} submitted! Net ${formatCedis(result.netAmount)} queued for payout.`
      );
      setWithdrawOpen(false);
      await loadEarnings();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Withdrawal failed");
    } finally {
      setSubmitting(false);
    }
  };

  const quickAmounts = useMemo(() => {
    const presets = [20, 50, 100].filter((amt) => amt >= minAmount && amt <= availableBalance);
    return presets;
  }, [minAmount, availableBalance]);

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          margin: "10px 22px 14px",
        }}
      >
        <h2 style={{ fontSize: 19, margin: 0 }}>Earnings &amp; Payouts</h2>
        <button
          type="button"
          className="filter-chip"
          onClick={loadEarnings}
          style={{ fontSize: 11.5, display: "inline-flex", alignItems: "center", gap: 6 }}
        >
          <Icon name="refresh" size={13} /> Refresh
        </button>
      </div>

      <div style={{ display: "flex", gap: 6, padding: "0 22px", marginBottom: 14 }}>
        {ranges.map((r) => (
          <button
            key={r}
            className={`filter-chip ${range === r ? "selected" : ""}`}
            onClick={() => setRange(r)}
          >
            {r}
          </button>
        ))}
      </div>

      {loading || !data ? (
        <div className="loading-center">
          <div className="spinner" />
        </div>
      ) : (
        <div className="split-layout equal" style={{ paddingTop: 4 }}>
          <div className="split-panel boxed">
            {/* Withdrawable Wallet Card */}
            <div
              style={{
                margin: "0 22px 14px",
                borderRadius: 20,
                padding: 20,
                background: "var(--ink)",
                color: "white",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ color: "rgba(255,255,255,0.72)", fontSize: 11.5 }}>
                  Available to withdraw
                </span>
                {data.pendingWithdrawals > 0 && (
                  <span
                    style={{
                      fontSize: 10.5,
                      padding: "3px 8px",
                      borderRadius: 999,
                      background: "rgba(245, 183, 0, 0.2)",
                      color: "#FCD34D",
                      fontWeight: 600,
                    }}
                  >
                    Pending: {formatCedis(data.pendingWithdrawals)}
                  </span>
                )}
              </div>

              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 28,
                  color: "white",
                  margin: "6px 0 14px",
                }}
              >
                {formatCedis(data.availableBalance)}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 22,
                  paddingTop: 12,
                  borderTop: "1px solid rgba(255,255,255,0.12)",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "white" }}>
                    {formatCedis(periodStats.amount)}
                  </div>
                  <div style={{ fontSize: 10.5, color: "rgba(255,255,255,0.65)", marginTop: 2 }}>
                    {range} earned
                  </div>
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "white" }}>
                    {periodStats.trips}
                  </div>
                  <div style={{ fontSize: 10.5, color: "rgba(255,255,255,0.65)", marginTop: 2 }}>
                    {range} trips
                  </div>
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "white" }}>
                    {data.totalTrips ?? periodStats.trips}
                  </div>
                  <div style={{ fontSize: 10.5, color: "rgba(255,255,255,0.65)", marginTop: 2 }}>
                    Lifetime trips
                  </div>
                </div>
              </div>
            </div>

            {/* Payout destination preview + Withdraw CTA */}
            <div style={{ padding: "0 22px 14px" }}>
              {data.savedAccount?.accountNumber && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 14px",
                    marginBottom: 12,
                    borderRadius: 14,
                    background: "#F8FAFC",
                    border: "1px solid var(--line)",
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--ink)", display: "flex", alignItems: "center", gap: 6 }}>
                      <Icon name={data.savedAccount.method === "mobile_money" ? "smartphone" : "bank"} size={14} color="var(--green-dark)" />
                      <span>{data.savedAccount.providerName}</span>
                    </div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                      {data.savedAccount.accountNumber} · {data.savedAccount.accountName}
                    </div>
                  </div>
                  <span style={{ fontSize: 11, color: "var(--green-dark)", fontWeight: 600 }}>
                    Default
                  </span>
                </div>
              )}

              <Button
                label={
                  canOpenWithdraw
                    ? "Withdraw Funds"
                    : `Minimum ${formatCedis(minAmount)} required to withdraw`
                }
                variant={canOpenWithdraw ? "primary" : "secondary"}
                disabled={!canOpenWithdraw}
                onClick={openWithdrawModal}
              />

              <div
                className="muted"
                style={{ fontSize: 11, textAlign: "center", marginTop: 8 }}
              >
                Min withdrawal {formatCedis(minAmount)} · Flat transfer fee{" "}
                {formatCedis(feeAmount)} · Mobile Money &amp; Ghana Banks
              </div>
            </div>
          </div>

          <div className="split-panel boxed">
            <SectionTitle title="Transaction history" />
            <div>
              {data.history.length === 0 ? (
                <p className="muted" style={{ margin: "12px 22px", fontSize: 12.5 }}>
                  Completed deliveries and withdrawals will appear here.
                </p>
              ) : (
                data.history.map((h) => {
                  const isWithdrawal = h.kind === "withdrawal" || h.amount < 0;
                  const isRefunded = h.status === "Rejected" || h.status === "Failed";

                  return (
                    <div
                      key={h.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 10,
                        margin: "0 22px 10px",
                        padding: 12,
                        border: "1px solid var(--line)",
                        borderRadius: 14,
                        background: isWithdrawal ? "#FAFAFA" : "white",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{h.label}</div>
                        <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                          {formatDateTime(h.when)}
                          {isWithdrawal && h.netAmount !== undefined && (
                            <>
                              {" "}
                              · Net {formatCedis(h.netAmount)} (Fee {formatCedis(h.fee ?? 1)})
                            </>
                          )}
                        </div>
                        {isWithdrawal && isRefunded && (
                          <div style={{ fontSize: 11, color: "#B91C1C", marginTop: 3 }}>
                            Refunded in full to your balance
                            {h.failureReason ? ` (${h.failureReason})` : ""}
                          </div>
                        )}
                      </div>

                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 13,
                            color: isWithdrawal
                              ? isRefunded
                                ? "var(--gray)"
                                : "var(--ink)"
                              : "var(--green-dark)",
                            textDecoration: isRefunded ? "line-through" : "none",
                          }}
                        >
                          {isWithdrawal
                            ? `− ${formatCedis(Math.abs(h.amount))}`
                            : `+ ${formatCedis(h.amount)}`}
                        </div>
                        {isWithdrawal && h.status && (
                          <div style={{ marginTop: 4 }}>
                            <StatusBadge
                              label={h.status}
                              tone={withdrawalBadgeTone(h.status)}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Withdraw Funds Modal */}
      {withdrawOpen && data && (
        <div
          className="modal-backdrop"
          onClick={() => !submitting && setWithdrawOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: 16,
          }}
        >
          <form
            onSubmit={submitWithdrawal}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "white",
              borderRadius: 22,
              padding: 22,
              boxShadow: "0 20px 50px rgba(0,0,0,0.22)",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 17 }}>Withdraw earnings</h3>
                <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                  Available: <strong>{formatCedis(availableBalance)}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawOpen(false)}
                disabled={submitting}
                style={{
                  border: "none",
                  background: "#F1F5F9",
                  borderRadius: 999,
                  width: 30,
                  height: 30,
                  cursor: "pointer",
                  fontSize: 14,
                }}
              >
                <Icon name="close" size={14} />
              </button>
            </div>

            {/* Payout Method Toggle */}
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              <button
                type="button"
                onClick={() => handleMethodSwitch("mobile_money")}
                style={{
                  flex: 1,
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: `1.5px solid ${
                    method === "mobile_money" ? "var(--green)" : "var(--line)"
                  }`,
                  background: method === "mobile_money" ? "var(--green-soft)" : "white",
                  color: method === "mobile_money" ? "var(--green-dark)" : "var(--ink)",
                  fontWeight: 600,
                  fontSize: 12.5,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <Icon name="smartphone" size={15} /> Mobile Money
              </button>
              <button
                type="button"
                onClick={() => handleMethodSwitch("bank")}
                style={{
                  flex: 1,
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: `1.5px solid ${method === "bank" ? "var(--green)" : "var(--line)"}`,
                  background: method === "bank" ? "var(--green-soft)" : "white",
                  color: method === "bank" ? "var(--green-dark)" : "var(--ink)",
                  fontWeight: 600,
                  fontSize: 12.5,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <Icon name="bank" size={15} /> Bank Account
              </button>
            </div>

            {/* Provider Dropdown */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 5 }}>
                {method === "mobile_money" ? "Mobile Money Network" : "Bank (GHIPSS)"}
              </label>
              <select
                value={selectedProvider.code}
                onChange={(e) => setProviderCode(e.target.value)}
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  fontSize: 13,
                  background: "white",
                }}
              >
                {providers.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Account / MoMo Number */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 5 }}>
                {method === "mobile_money" ? "Mobile Money Number" : "Account Number"}
              </label>
              <input
                type="tel"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={
                  method === "mobile_money" ? "e.g. 0241234567" : "Enter bank account number"
                }
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  fontSize: 13,
                }}
              />
            </div>

            {/* Account Holder Name */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 5 }}>
                Registered Account Name
              </label>
              <input
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="Full name on wallet or bank account"
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  fontSize: 13,
                }}
              />
            </div>

            {/* Withdrawal Amount + Quick Presets */}
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 5 }}>
                Amount to withdraw (GH₵)
              </label>
              <input
                type="number"
                step="0.01"
                min={minAmount}
                max={availableBalance}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder={`Min ${minAmount.toFixed(2)}`}
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  fontSize: 14,
                  fontWeight: 600,
                }}
              />

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                {quickAmounts.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className="filter-chip"
                    onClick={() => setAmountInput(amt.toFixed(2))}
                    style={{ fontSize: 11.5 }}
                  >
                    GH₵ {amt}
                  </button>
                ))}
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => setAmountInput(availableBalance.toFixed(2))}
                  style={{ fontSize: 11.5 }}
                >
                  Max ({formatCedis(availableBalance)})
                </button>
              </div>
            </div>

            {/* Live Fee & Net Breakdown */}
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 14,
                background: "#F8FAFC",
                border: "1px solid var(--line)",
                marginBottom: 14,
                fontSize: 12.5,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 6,
                }}
              >
                <span className="muted">Deducted from balance</span>
                <span>{formatCedis(validNumericAmount)}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 6,
                }}
              >
                <span className="muted">Transfer fee</span>
                <span>− {formatCedis(feeAmount)}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  paddingTop: 6,
                  borderTop: "1px solid var(--line)",
                  fontWeight: 700,
                  color: "var(--green-dark)",
                }}
              >
                <span>You receive ({selectedProvider.name})</span>
                <span>{formatCedis(netReceive)}</span>
              </div>
            </div>

            {formError && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 12,
                  background: "#FEF2F2",
                  color: "#B91C1C",
                  fontSize: 12,
                  marginBottom: 12,
                }}
              >
                {formError}
              </div>
            )}

            <div style={{ display: "flex", gap: 10 }}>
              <Button
                label="Cancel"
                variant="secondary"
                type="button"
                disabled={submitting}
                onClick={() => setWithdrawOpen(false)}
              />
              <Button
                label={submitting ? "Submitting…" : `Request ${formatCedis(netReceive)}`}
                variant="primary"
                type="submit"
                loading={submitting}
                disabled={submitting}
                onClick={() => {}}
              />
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
