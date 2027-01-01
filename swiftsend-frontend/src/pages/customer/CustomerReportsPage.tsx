import React, { useEffect, useMemo, useState } from "react";
import { StatusBadge, BadgeTone } from "@/components/Primitives";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { OrderSummary, CustomerPaymentTxn } from "@/services/mockApi";
import { CustomerUser } from "@/types";
import { formatCedis, formatDateTime } from "@/utils/formatters";
import { downloadReceiptPdf } from "@/utils/pdfReceipt";
import { isNativeMobile, shareBlobNatively } from "@/services/nativeBridge";
import { formatScheduledWindow } from "@/utils/schedule";

type ViewFilter = "All" | "Deliveries" | "Payments";
type StatusFilter = "All" | "Completed" | "Active" | "Cancelled";

const statusTone: Record<string, BadgeTone> = {
  "In transit": "blue",
  "In Transit": "blue",
  Arriving: "purple",
  "Rider Arriving": "purple",
  Pending: "gray",
  "Searching Rider": "gray",
  "Rider Accepted": "blue",
  "Picked Up": "blue",
  Delivered: "green",
  Cancelled: "red",
  Success: "green",
  Refunded: "orange",
};

const ACTIVE_STATUS_SET = new Set([
  "In transit",
  "In Transit",
  "Arriving",
  "Rider Arriving",
  "Pending",
  "Searching Rider",
  "Rider Accepted",
  "Picked Up",
]);

export const CustomerReportsPage: React.FC = () => {
  const { session } = useAuth();
  const { toast } = useUI();
  const customer = session?.user as CustomerUser | undefined;

  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  const [txns, setTxns] = useState<CustomerPaymentTxn[] | null>(null);
  const [view, setView] = useState<ViewFilter>("All");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [search, setSearch] = useState("");

  useEffect(() => {
    Promise.all([api.fetchCustomerOrders(), api.fetchCustomerPayments()]).then(([o, t]) => {
      setOrders(o);
      setTxns(t);
    });
  }, []);

  const stats = useMemo(() => {
    const orderList = orders ?? [];
    const txnList = txns ?? [];
    const completed = orderList.filter((o) => o.status === "Delivered").length;
    const active = orderList.filter((o) => ACTIVE_STATUS_SET.has(o.status)).length;
    const cancelled = orderList.filter((o) => o.status === "Cancelled").length;
    const totalDeliverySpend = orderList
      .filter((o) => o.status !== "Cancelled")
      .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
    const paidCount = txnList.filter((t) => t.type !== "Refund").length;

    return {
      totalOrders: orderList.length,
      completed,
      active,
      cancelled,
      totalDeliverySpend,
      totalTransactions: txnList.length,
      paidCount,
    };
  }, [orders, txns]);

  const filteredOrders = useMemo(() => {
    if (!orders) return [];
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === "Completed" && o.status !== "Delivered") return false;
      if (statusFilter === "Active" && !ACTIVE_STATUS_SET.has(o.status)) return false;
      if (statusFilter === "Cancelled" && o.status !== "Cancelled") return false;
      if (!q) return true;
      return (
        (o.trackingNumber || o.id).toLowerCase().includes(q) ||
        o.route.toLowerCase().includes(q) ||
        (o.riderName || "").toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const filteredTxns = useMemo(() => {
    if (!txns) return [];
    const q = search.trim().toLowerCase();
    return txns.filter((t) => {
      if (!q) return true;
      return (
        t.label.toLowerCase().includes(q) ||
        (t.trackingNumber || "").toLowerCase().includes(q) ||
        (t.reference || "").toLowerCase().includes(q)
      );
    });
  }, [txns, search]);

  const handleDownloadOrderReceipt = (order: OrderSummary) => {
    const [pickupPart, dropoffPart] = order.route.split("→").map((s) => s.trim());
    const amount = Number(order.amount) || 0;
    const baseFee = order.baseFee ?? Math.min(15, amount);
    const serviceFee = order.serviceFee ?? (amount > baseFee ? 2 : 0);
    const distanceFee = order.distanceFee ?? Math.max(0, Math.round((amount - baseFee - serviceFee) * 100) / 100);

    const filename = downloadReceiptPdf({
      receiptNumber: `RCP-${(order.trackingNumber || order.id).replace(/[^a-zA-Z0-9]/g, "").slice(-6)}`,
      trackingNumber: order.trackingNumber || order.id,
      issuedAt: order.createdAt || order.when || new Date().toISOString(),
      customerName: order.customerName || customer?.fullName || "SwiftSend Customer",
      customerPhone: order.customerPhone || customer?.phone,
      customerEmail: customer?.email,
      pickupAddress: order.pickupAddress || pickupPart || "Pickup location",
      dropoffAddress: order.dropoffAddress || dropoffPart || "Drop-off location",
      vehicleType: order.vehicleType,
      scheduledPickupLabel:
        order.deliveryType === "scheduled" && (order.scheduledLabel || order.scheduledAt)
          ? order.scheduledLabel || formatScheduledWindow(order.scheduledAt)
          : undefined,
      distanceKm: order.distanceKm,
      etaMinutes: order.etaMinutes,
      baseFee,
      distanceFee,
      surgeFee: order.surgeFee,
      serviceFee,
      promoCode: order.promoCode,
      discountAmount: order.discountAmount,
      totalPaid: amount,
      paymentMethod: order.paymentMethod || "Mobile Money / Card (Paystack)",
      status: order.status,
    });
    toast(`Downloaded ${filename}`);
  };

  const handleExportCsv = () => {
    const lines: string[] = ["Category,Reference/Tracking,Description,Status,Amount (GHS),Date"];
    filteredOrders.forEach((o) => {
      const ref = (o.trackingNumber || o.id).replace(/,/g, " ");
      const desc = o.route.replace(/,/g, " ");
      lines.push(`Delivery,"${ref}","${desc}","${o.status}",${Number(o.amount).toFixed(2)},"${o.when}"`);
    });
    filteredTxns.forEach((t) => {
      const ref = (t.trackingNumber || t.reference || t.id).replace(/,/g, " ");
      const desc = t.label.replace(/,/g, " ");
      lines.push(`Payment,"${ref}","${desc}","${t.status ?? "Success"}",${t.amount.toFixed(2)},"${t.when}"`);
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const filename = `SwiftSend-Customer-Report-${new Date().toISOString().slice(0, 10)}.csv`;
    if (isNativeMobile()) {
      shareBlobNatively(blob, filename, "SwiftSend Customer Report CSV").catch(() => {});
      toast("Opening share sheet…");
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast("Report CSV exported.");
  };

  if (!orders || !txns) {
    return (
      <div className="loading-center">
        <div className="spinner" />
        Loading your reports…
      </div>
    );
  }

  return (
    <div className="customer-reports-page">
      <div className="reports-header">
        <div>
          <h2 style={{ fontSize: 20 }}>Delivery &amp; Payment Reports</h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
            Your complete delivery activity, payment breakdown &amp; downloadable PDF receipts
          </p>
        </div>
        <button type="button" className="filter-chip" onClick={handleExportCsv} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Icon name="download" size={14} /> Export CSV
        </button>
      </div>

      <div className="reports-kpi-grid">
        <div className="report-kpi-card accent-green">
          <div className="label">Total Spent (Deliveries)</div>
          <div className="value">{formatCedis(stats.totalDeliverySpend)}</div>
          <div className="sub">{stats.totalOrders} total bookings</div>
        </div>
        <div className="report-kpi-card">
          <div className="label">Completed Deliveries</div>
          <div className="value">{stats.completed}</div>
          <div className="sub">{stats.active} active · {stats.cancelled} cancelled</div>
        </div>
        <div className="report-kpi-card">
          <div className="label">Payment Records</div>
          <div className="value">{stats.totalTransactions}</div>
          <div className="sub">{stats.paidCount} delivery payments</div>
        </div>
      </div>

      <div className="reports-controls">
        <div className="reports-chip-group">
          {(["All", "Deliveries", "Payments"] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`filter-chip ${view === v ? "selected" : ""}`}
              onClick={() => setView(v)}
            >
              {v}
            </button>
          ))}
        </div>

        <input
          id="customer-reports-search"
          name="customerReportsSearch"
          type="search"
          className="admin-search"
          placeholder="Search tracking #, route, reference…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {view !== "Payments" && (
        <div style={{ marginBottom: 20 }}>
          <div className="section-title" style={{ marginTop: 12 }}>
            <h3>Delivery History ({filteredOrders.length})</h3>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(["All", "Completed", "Active", "Cancelled"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`filter-chip ${statusFilter === s ? "selected" : ""}`}
                  style={{ padding: "5px 11px", fontSize: 11.5 }}
                  onClick={() => setStatusFilter(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <p className="muted text-center" style={{ padding: "24px 22px", fontSize: 13 }}>
              No delivery records match your filter.
            </p>
          ) : (
            <div className="list-grid">
              {filteredOrders.map((o) => {
                const amount = Number(o.amount) || 0;
                return (
                  <div key={o.id} className="row-list-item report-item-card">
                    <div className="icon"><Icon name="package" size={18} /></div>
                    <div className="meta">
                      <div className="title">{o.route}</div>
                      <div className="sub">
                        <span className="tracking-inline">#{o.trackingNumber || o.id}</span> · {formatCedis(amount)}
                      </div>
                      <div className="sub" style={{ fontSize: 11 }}>
                        {formatDateTime(o.when)}
                        {o.riderName ? ` · Rider: ${o.riderName}` : ""}
                      </div>
                      {o.deliveryType === "scheduled" && (o.scheduledLabel || o.scheduledAt) && (
                        <div className="scheduled-inline-note">
                          <Icon name="calendar" size={12} color="var(--green-dark)" />
                          <span>Scheduled pickup: {o.scheduledLabel || formatScheduledWindow(o.scheduledAt)}</span>
                        </div>
                      )}
                      {o.status !== "Cancelled" && (
                        <button
                          type="button"
                          className="receipt-link-btn"
                          onClick={() => handleDownloadOrderReceipt(o)}
                        >
                          <Icon name="download" size={13} /> Download PDF Receipt
                        </button>
                      )}
                    </div>
                    <StatusBadge label={o.status} tone={statusTone[o.status] ?? "gray"} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {view !== "Deliveries" && (
        <div>
          <div className="section-title">
            <h3>Payment Transactions ({filteredTxns.length})</h3>
          </div>

          {filteredTxns.length === 0 ? (
            <p className="muted text-center" style={{ padding: "24px 22px", fontSize: 13 }}>
              No payment records match your search.
            </p>
          ) : (
            <div className="list-grid">
              {filteredTxns.map((t) => {
                const isRefund = t.type === "Refund";
                return (
                  <div key={t.id} className="row-list-item">
                    <div
                      className="icon"
                      style={{
                        background: isRefund ? "var(--warning-soft)" : "var(--green-soft)",
                        color: isRefund ? "var(--warning)" : "var(--green-dark)",
                      }}
                    >
                      <Icon name={isRefund ? "refresh" : "payments"} size={17} />
                    </div>
                    <div className="meta">
                      <div className="title">{t.label}</div>
                      <div className="sub">
                        {t.trackingNumber ? `#${t.trackingNumber} · ` : t.reference ? `${t.reference} · ` : ""}
                        {formatDateTime(t.when)}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 13,
                          color: isRefund ? "var(--warning)" : "var(--ink)",
                        }}
                      >
                        {formatCedis(Math.abs(t.amount))}
                      </div>
                      {t.status && (
                        <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>{t.status}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
