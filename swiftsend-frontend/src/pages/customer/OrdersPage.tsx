import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StatusBadge, BadgeTone } from "@/components/Primitives";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { useDelivery } from "@/context/DeliveryContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { OrderSummary } from "@/services/mockApi";
import { CustomerUser } from "@/types";
import { formatCedis, formatDateTime } from "@/utils/formatters";
import { downloadReceiptPdf } from "@/utils/pdfReceipt";
import { formatScheduledWindow } from "@/utils/schedule";

const tabs = ["All", "Active", "Completed", "Cancelled"] as const;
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

export const OrdersPage: React.FC = () => {
  const navigate = useNavigate();
  const { session } = useAuth();
  const { setDraft } = useDelivery();
  const { toast, confirm } = useUI();
  const customer = session?.user as CustomerUser | undefined;

  const [tab, setTab] = useState<(typeof tabs)[number]>("All");
  const [search, setSearch] = useState("");
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);

  const load = useCallback(() => {
    api.fetchCustomerOrders().then(setOrders);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!orders) return [];
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (tab === "Active" && !ACTIVE_STATUS_SET.has(o.status)) return false;
      if (tab === "Completed" && o.status !== "Delivered") return false;
      if (tab === "Cancelled" && o.status !== "Cancelled") return false;
      if (!q) return true;
      return (
        (o.trackingNumber || o.id).toLowerCase().includes(q) ||
        o.route.toLowerCase().includes(q) ||
        (o.riderName || "").toLowerCase().includes(q)
      );
    });
  }, [orders, tab, search]);

  const handleTrackOrder = (order: OrderSummary) => {
    if (order.pickupAddress && order.dropoffAddress) {
      setDraft({
        pickupAddress: order.pickupAddress,
        dropoffAddress: order.dropoffAddress,
        pickupLat: undefined,
        pickupLng: undefined,
        dropoffLat: undefined,
        dropoffLng: undefined,
      });
    }
    if (order.status === "Pending" || order.status === "Searching Rider") {
      navigate("/customer/searching");
    } else {
      navigate("/customer/tracking");
    }
  };

  const handleCancelOrder = async (e: React.MouseEvent, order: OrderSummary) => {
    e.stopPropagation();
    const ok = await confirm({
      title: "Cancel delivery",
      message: `Cancel delivery #${order.trackingNumber || order.id}?`,
      confirmLabel: "Cancel delivery",
      destructive: true,
    });
    if (!ok) return;
    await api.cancelDelivery(order.id);
    toast("Delivery cancelled.");
    load();
  };

  const handleDownloadReceipt = (e: React.MouseEvent, order: OrderSummary) => {
    e.stopPropagation();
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
      paymentMethod: order.paymentMethod || "Mobile Money / Paystack",
      status: order.status,
    });
    toast(`Downloaded ${filename}`);
  };

  return (
    <div>
      <div className="reports-header">
        <div>
          <h2 style={{ fontSize: 20 }}>My Deliveries</h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
            Monitor live dispatches, manage active orders &amp; download receipts
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="filter-chip" onClick={() => navigate("/customer/reports")} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icon name="reports" size={14} /> Reports
          </button>
          <button type="button" className="add-btn" onClick={() => navigate("/customer/request")}>
            + Send Package
          </button>
        </div>
      </div>

      <div className="reports-controls">
        <div className="reports-chip-group">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              className={`filter-chip ${tab === t ? "selected" : ""}`}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <input
          id="orders-search"
          name="ordersSearch"
          type="search"
          className="admin-search"
          placeholder="Search tracking # or route…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {!orders ? (
        <div className="loading-center">
          <div className="spinner" />
        </div>
      ) : filtered.length === 0 ? (
        <p className="muted text-center" style={{ marginTop: 30, fontSize: 13 }}>
          No {tab === "All" ? "" : `${tab.toLowerCase()} `}deliveries found.
        </p>
      ) : (
        <div className="list-grid">
          {filtered.map((o) => {
            const isActive = ACTIVE_STATUS_SET.has(o.status);
            const canCancel = o.status === "Pending" || o.status === "Searching Rider";
            const numericAmount =
              typeof o.amount === "number"
                ? o.amount
                : parseFloat(String(o.amount).replace(/[^0-9.]/g, "")) || 0;

            return (
              <div
                key={o.id}
                className="row-list-item report-item-card"
                onClick={isActive ? () => handleTrackOrder(o) : undefined}
                style={{ cursor: isActive ? "pointer" : "default" }}
              >
                <div className="icon"><Icon name="package" size={18} /></div>
                <div className="meta">
                  <div className="title">{o.route}</div>
                  <div className="sub">
                    {o.trackingNumber ? `#${o.trackingNumber} · ` : ""}
                    {formatCedis(numericAmount)} · {formatDateTime(o.when)}
                  </div>
                  {o.deliveryType === "scheduled" && (o.scheduledLabel || o.scheduledAt) && (
                    <div className="scheduled-inline-note">
                      <Icon name="calendar" size={12} color="var(--green-dark)" />
                      <span>Scheduled pickup: {o.scheduledLabel || formatScheduledWindow(o.scheduledAt)}</span>
                    </div>
                  )}
                  {isActive && (
                    <div
                      style={{
                        marginTop: 5,
                        fontSize: 11,
                        fontWeight: 700,
                        color: "var(--green-dark)",
                        display: "flex",
                        gap: 10,
                        flexWrap: "wrap",
                        alignItems: "center",
                      }}
                    >
                      {o.deliveryOtp && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Icon name="lock" size={12} /> OTP: {o.deliveryOtp}
                        </span>
                      )}
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Icon name="location" size={12} /> Tap to track live →
                      </span>
                      {canCancel && (
                        <button
                          type="button"
                          onClick={(e) => handleCancelOrder(e, o)}
                          style={{
                            border: "1px solid #FECACA",
                            background: "#FEF2F2",
                            color: "var(--danger)",
                            borderRadius: 999,
                            padding: "2px 8px",
                            fontSize: 10.5,
                            fontWeight: 700,
                          }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  )}
                  {o.status === "Delivered" && (
                    <button
                      type="button"
                      className="receipt-link-btn"
                      onClick={(e) => handleDownloadReceipt(e, o)}
                    >
                      <Icon name="download" size={13} /> Download Receipt (PDF)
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
  );
};
