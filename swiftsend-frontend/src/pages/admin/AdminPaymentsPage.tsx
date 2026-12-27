import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StatusBadge, BadgeTone } from "@/components/Primitives";
import { Icon } from "@/components/Icon";
import { DataTable, Column, IconAction } from "@/components/AdminWidgets";
import { FormModal, FormField } from "@/components/FormModal";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { AdminPaymentRow, PaymentStatus } from "@/services/mockApi";
import { formatCedis } from "@/utils/formatters";
import { AdminRecordDetail, AdminRecordModal } from "@/components/AdminRecordModal";

const typeFilters = ["All", "Delivery payment", "Rider payout", "Refund"] as const;
const statusOptions: PaymentStatus[] = ["Success", "Pending", "Failed"];
const tones: Record<PaymentStatus, BadgeTone> = {
  Success: "green",
  Processing: "blue",
  Pending: "orange",
  Failed: "red",
  Rejected: "red",
};

const fields: FormField[] = [
  { key: "status", label: "Status", type: "select", options: statusOptions },
];

export const AdminPaymentsPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast, confirm } = useUI();
  const [rows, setRows] = useState<AdminPaymentRow[] | null>(null);
  const [filter, setFilter] = useState<(typeof typeFilters)[number]>("All");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<AdminPaymentRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ reference: string; details: AdminRecordDetail[] } | null>(null);

  const load = () => api.fetchAdminPayments().then(setRows);
  useEffect(() => {
    load();
  }, []);

  const save = async (values: Record<string, any>) => {
    setSaving(true);
    try {
      if (!modal) return;
      await api.updateAdminPaymentStatus(modal.id, values.status);
      toast("Transaction status updated.");
      await load();
      setModal(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update transaction.");
    } finally {
      setSaving(false);
    }
  };

  const view = (row: AdminPaymentRow) => {
    setViewing({
      reference: row.reference || row.id,
      details: [
        { label: "Reference", value: row.reference || row.id },
        { label: "Gateway reference", value: row.transactionRef ?? "—" },
        { label: "Type", value: row.type },
        { label: "User", value: row.user },
        { label: "Destination", value: row.destination ?? "—" },
        { label: "Delivery tracking", value: row.trackingNumber ?? "—" },
        { label: "Amount", value: formatCedis(row.amount) },
        { label: "Fee", value: row.fee === undefined ? "—" : formatCedis(row.fee) },
        { label: "Net amount", value: row.netAmount === undefined ? "—" : formatCedis(row.netAmount) },
        { label: "Status", value: row.status },
        { label: "Failure reason", value: row.failureReason ?? "—" },
        { label: "Created", value: row.createdAt ? new Date(row.createdAt).toLocaleString() : "—" },
      ],
    });
  };

  const remove = async (row: AdminPaymentRow) => {
    const ok = await confirm({
      title: "Delete transaction",
      message: `Remove transaction ${row.reference || row.id}?`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.deleteAdminPayment(row.id);
      toast("Transaction deleted.");
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not delete transaction.");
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
                <Icon name="package" size={13} /> {trackingRef}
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
      header: "Actions",
      render: (r) => {
        const isPendingPayout =
          r.type === "Rider payout" && r.status === "Pending" && Boolean(r.withdrawalId);
        const busy = processingId === r.id;

        if (isPendingPayout) {
          return (
            <div className="table-actions" style={{ gap: 6 }}>
              <IconAction icon="view" title="View payout details" onClick={() => view(r)} />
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
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <Icon name="approve" size={13} color="#ffffff" /> {busy ? "Paying…" : "Approve & Pay"}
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
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <Icon name="close" size={13} color="#B91C1C" /> Reject
              </button>
            </div>
          );
        }

        return (
          <div className="table-actions">
            <IconAction icon="view" title="View transaction details" onClick={() => view(r)} />
            {r.type !== "Rider payout" && (
              <IconAction icon="edit" title="Edit transaction status" onClick={() => setModal(r)} />
            )}
            <IconAction icon="delete" title="Delete transaction" onClick={() => remove(r)} />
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
            id="admin-payments-search"
            name="adminPaymentsSearch"
            type="search"
            className="admin-search"
            placeholder="Search tracking # or user…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="filter-chip" onClick={load} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icon name="refresh" size={13} /> Refresh
          </button>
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
        visible={Boolean(modal)}
        title="Edit transaction status"
        fields={fields}
        initialValues={modal ? { status: modal.status } : {}}
        onClose={() => setModal(null)}
        onSubmit={save}
        loading={saving}
      />
      <AdminRecordModal
        visible={Boolean(viewing)}
        title={viewing ? `Transaction · ${viewing.reference}` : "Transaction"}
        details={viewing?.details ?? null}
        onClose={() => setViewing(null)}
      />
    </div>
  );
};
