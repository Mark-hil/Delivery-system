import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StatusBadge, BadgeTone } from "@/components/Primitives";
import { DataTable, Column, AddButton, IconAction } from "@/components/AdminWidgets";
import { FormModal, FormField } from "@/components/FormModal";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { AdminPaymentRow, PaymentStatus } from "@/services/mockApi";
import { formatCedis } from "@/utils/formatters";

const typeFilters = ["All", "Delivery payment", "Rider payout", "Refund"] as const;
const statusOptions: PaymentStatus[] = ["Success", "Processing", "Pending", "Failed", "Rejected"];
const tones: Record<PaymentStatus, BadgeTone> = {
  Success: "green",
  Processing: "blue",
  Pending: "orange",
  Failed: "red",
  Rejected: "red",
};

const fields: FormField[] = [
  { key: "trackingNumber", label: "Delivery tracking number (optional)", type: "text" },
  { key: "user", label: "User / rider", type: "text" },
  { key: "type", label: "Type", type: "select", options: ["Delivery payment", "Rider payout", "Refund"] },
  { key: "amount", label: "Amount (GH₵)", type: "number" },
  { key: "status", label: "Status", type: "select", options: statusOptions },
];

export const AdminPaymentsPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast, confirm } = useUI();
  const [rows, setRows] = useState<AdminPaymentRow[] | null>(null);
  const [filter, setFilter] = useState<(typeof typeFilters)[number]>("All");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<{ mode: "add" | "edit"; row?: AdminPaymentRow } | null>(null);
  const [saving, setSaving] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = () => api.fetchAdminPayments().then(setRows);
  useEffect(() => {
    load();
  }, []);

  const save = async (values: Record<string, any>) => {
    setSaving(true);
    try {
      if (modal?.mode === "add") {
        const tracking = values.trackingNumber?.trim() || undefined;
        await api.createAdminPayment({
          reference: tracking || `TXN-${Date.now().toString().slice(-6)}`,
          trackingNumber: tracking,
          user: values.user,
          type: values.type ?? "Delivery payment",
          amount: values.amount ?? 0,
          status: values.status ?? "Pending",
        });
        toast("Transaction added.");
      } else if (modal?.row) {
        await api.updateAdminPaymentStatus(modal.row.id, values.status);
        toast("Transaction updated.");
      }
      await load();
      setModal(null);
    } finally {
      setSaving(false);
    }
  };

  const approvePayout = async (row: AdminPaymentRow) => {
    if (!row.withdrawalId) return;
    const netLabel = formatCedis(row.netAmount ?? row.amount);
    const ok = await confirm({
      title: "Approve & disburse rider payout",
      message: `Send ${netLabel} via Paystack Transfer to ${row.destination || row.user}?`,
      confirmLabel: "Approve & Pay",
    });
    if (!ok) return;

    setProcessingId(row.id);
    try {
      await api.approveAdminWithdrawal(row.withdrawalId);
      toast(`Payout ${row.reference || row.id} disbursed (${netLabel}) and SMS sent to ${row.user}.`);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to disburse payout");
      await load();
    } finally {
      setProcessingId(null);
    }
  };

  const rejectPayout = async (row: AdminPaymentRow) => {
    if (!row.withdrawalId) return;
    const grossLabel = formatCedis(row.amount);
    const ok = await confirm({
      title: "Reject & refund withdrawal",
      message: `Reject this payout and refund ${grossLabel} in full back to ${row.user}'s withdrawable balance?`,
      confirmLabel: "Reject & Refund",
      destructive: true,
    });
    if (!ok) return;

    setProcessingId(row.id);
    try {
      await api.rejectAdminWithdrawal(row.withdrawalId, "Rejected by admin");
      toast(`Withdrawal rejected and ${grossLabel} refunded to ${row.user}.`);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to reject payout");
    } finally {
      setProcessingId(null);
    }
  };

  const remove = async (row: AdminPaymentRow) => {
    const ok = await confirm({
      title: "Delete transaction",
      message: `Remove ${row.reference || row.id}?`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    await api.deleteAdminPayment(row.id);
    toast("Transaction deleted.");
    load();
  };

  const filtered = useMemo(() => {
    if (!rows) return [];
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== "All" && r.type !== filter) return false;
      if (!q) return true;
      return (
        (r.reference || "").toLowerCase().includes(q) ||
        (r.trackingNumber || "").toLowerCase().includes(q) ||
        r.user.toLowerCase().includes(q) ||
        (r.transactionRef || "").toLowerCase().includes(q)
      );
    });
  }, [rows, filter, search]);

  if (!rows) {
    return (
      <div className="loading-center">
        <div className="spinner" />
      </div>
    );
  }

  const pendingPayoutCount = rows.filter(
    (r) => r.type === "Rider payout" && r.status === "Pending"
  ).length;
  const totalSuccessfulDeliveryPayments = rows
    .filter((r) => r.type === "Delivery payment" && r.status === "Success")
    .reduce((sum, r) => sum + r.amount, 0);

  const columns: Column<AdminPaymentRow>[] = [
    {
      key: "reference",
      header: "Tracking / Reference",
      render: (r) => {
        const trackingRef = r.trackingNumber || (r.type !== "Rider payout" ? r.reference : undefined);
        const canLinkToDelivery = Boolean(trackingRef && (r.type !== "Rider payout" || r.deliveryId));
        return (
          <div>
            {canLinkToDelivery ? (
              <button
                type="button"
                className="tracking-pill-btn"
                title="View associated delivery"
                onClick={() => navigate(`/admin/deliveries?tracking=${encodeURIComponent(trackingRef!)}`)}
              >
                📦 {trackingRef}
              </button>
            ) : (
              <span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 600 }}>
                {r.reference || r.id}
              </span>
            )}
            {r.transactionRef && r.transactionRef !== r.reference && (
              <div className="muted" style={{ fontSize: 10.5, marginTop: 2, fontFamily: "monospace" }}>
                Gateway: {r.transactionRef}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "user",
      header: "User / Destination",
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.user}</div>
          {r.destination && (
            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
              {r.destination}
            </div>
          )}
          {r.failureReason && (r.status === "Failed" || r.status === "Rejected") && (
            <div style={{ fontSize: 11, color: "#B91C1C", marginTop: 2 }}>
              {r.failureReason} (Refunded)
            </div>
          )}
        </div>
      ),
    },
    { key: "type", header: "Type", render: (r) => r.type },
    {
      key: "amount",
      header: "Amount",
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{formatCedis(r.amount)}</div>
          {r.type === "Rider payout" && r.netAmount !== undefined && (
            <div className="muted" style={{ fontSize: 11, marginTop: 1 }}>
              Net {formatCedis(r.netAmount)} · Fee {formatCedis(r.fee ?? 0)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge label={r.status} tone={tones[r.status]} />,
    },
    {
      key: "actions",
      header: "",
      render: (r) => {
        const isPendingPayout =
          r.type === "Rider payout" && r.status === "Pending" && Boolean(r.withdrawalId);
        const busy = processingId === r.id;

        if (isPendingPayout) {
          return (
            <div className="table-actions" style={{ gap: 6 }}>
              <button
                type="button"
                disabled={busy}
                onClick={() => approvePayout(r)}
                style={{
                  padding: "6px 10px",
                  borderRadius: 8,
                  border: "none",
                  background: "var(--green)",
                  color: "white",
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: busy ? "wait" : "pointer",
                }}
              >
                {busy ? "Paying…" : "✓ Approve & Pay"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => rejectPayout(r)}
                style={{
                  padding: "6px 10px",
                  borderRadius: 8,
                  border: "1px solid #FECACA",
                  background: "#FEF2F2",
                  color: "#B91C1C",
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: busy ? "wait" : "pointer",
                }}
              >
                ✕ Reject
              </button>
            </div>
          );
        }

        if (r.type === "Rider payout") {
          return null;
        }

        return (
          <div className="table-actions">
            <IconAction icon="✎" title="Edit" onClick={() => setModal({ mode: "edit", row: r })} />
            <IconAction icon="🗑" color="var(--danger)" title="Delete" onClick={() => remove(r)} />
          </div>
        );
      },
    },
  ];

  return (
    <div className="admin-page">
      <div className="admin-topbar">
        <div>
          <h2>Payments</h2>
          <div className="sub">
            Delivery transactions linked by tracking number · Verified Delivery Revenue:{" "}
            <strong>{formatCedis(totalSuccessfulDeliveryPayments)}</strong>
          </div>
        </div>
        <div className="admin-topbar-actions">
          <input
            type="search"
            className="admin-search"
            placeholder="Search tracking # or user…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="filter-chip" onClick={load}>
            ↻ Refresh
          </button>
          <AddButton label="New entry" onClick={() => setModal({ mode: "add" })} />
        </div>
      </div>

      <div className="filter-row">
        {typeFilters.map((t) => (
          <button
            key={t}
            type="button"
            className={`filter-chip ${filter === t ? "selected" : ""}`}
            onClick={() => setFilter(t)}
          >
            {t}
            {t === "Rider payout" && pendingPayoutCount > 0
              ? ` (${pendingPayoutCount} pending)`
              : ""}
          </button>
        ))}
      </div>

      <DataTable columns={columns} rows={filtered} />

      <FormModal
        visible={!!modal}
        title={modal?.mode === "add" ? "New transaction" : "Edit transaction"}
        fields={fields}
        initialValues={modal?.row ?? { type: "Delivery payment", status: "Pending" }}
        onClose={() => setModal(null)}
        onSubmit={save}
        loading={saving}
      />
    </div>
  );
};
