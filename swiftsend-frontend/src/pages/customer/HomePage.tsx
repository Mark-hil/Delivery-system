import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapBlock } from "@/components/MapBlock";
import { SectionTitle, StatusBadge, BadgeTone } from "@/components/Primitives";
import { Icon, IconName } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { useDelivery } from "@/context/DeliveryContext";
import * as api from "@/services/mockApi";
import { OrderSummary, PlatformSettings } from "@/services/mockApi";
import { CustomerUser } from "@/types";
import { formatCedis, formatDateTime, initialsOf } from "@/utils/formatters";
import { formatScheduledWindow } from "@/utils/schedule";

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

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { session } = useAuth();
  const { setDraft } = useDelivery();
  const customer = session?.user as CustomerUser | undefined;
  const displayName =
    customer?.fullName?.trim().split(/\s+/)[0] ||
    customer?.email?.split("@")[0] ||
    customer?.phone ||
    "Friend";

  const [recents, setRecents] = useState<OrderSummary[] | null>(null);
  const [promo, setPromo] = useState<Pick<PlatformSettings, "promoTitle" | "promoSubtitle" | "promoPercentLabel">>({
    promoTitle: "Get 20% off your next 3 deliveries",
    promoSubtitle: "Use code SWIFT20 at checkout",
    promoPercentLabel: "20% OFF",
  });

  useEffect(() => {
    api.fetchCustomerOrders().then((orders) => setRecents(orders.slice(0, 3))).catch(() => setRecents([]));
    api.getPlatformSettings().then((s) => {
      setPromo({
        promoTitle: s.promoTitle,
        promoSubtitle: s.promoSubtitle,
        promoPercentLabel: s.promoPercentLabel,
      });
    }).catch(() => {});
  }, []);

  const quickActions: { label: string; bg: string; color: string; icon: IconName; onClick: () => void }[] = [
    {
      label: "Send package",
      bg: "var(--green-soft)",
      color: "var(--green-dark)",
      icon: "package",
      onClick: () => {
        setDraft({ deliveryType: "immediate" });
        navigate("/customer/request");
      },
    },
    {
      label: "Schedule",
      bg: "#FFF6DE",
      color: "#9A6B00",
      icon: "calendar",
      onClick: () => {
        setDraft({ deliveryType: "scheduled" });
        navigate("/customer/request");
      },
    },
    {
      label: "My Deliveries",
      bg: "var(--blue-soft)",
      color: "var(--blue)",
      icon: "truck",
      onClick: () => navigate("/customer/orders"),
    },
    {
      label: "Reports",
      bg: "var(--purple-soft)",
      color: "var(--purple)",
      icon: "reports",
      onClick: () => navigate("/customer/reports"),
    },
  ];

  const handlePromoClick = () => {
    const match = promo.promoSubtitle.match(/\b([A-Z0-9]{4,16})\b/);
    if (match) {
      setDraft({ promoCode: match[1] });
    }
    navigate("/customer/request");
  };

  return (
    <div>
      <div className="split-layout equal map-right">
        <div className="split-panel boxed">
          <div style={{ padding: "4px 22px 0" }}>
            <h2 style={{ fontSize: 20 }}>Hi {displayName}</h2>
            <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
              Where do you need a delivery today?
            </p>
          </div>

          <button
            type="button"
            className="home-search-pill"
            onClick={() => navigate("/customer/request")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              background: "var(--bg)",
              borderRadius: 14,
              padding: 14,
              margin: "16px 22px 16px",
              border: "1px solid var(--line)",
              width: "calc(100% - 44px)",
              textAlign: "left",
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: 4, background: "var(--green)" }} />
            <span className="muted" style={{ fontSize: 13.5 }}>
              Where are we picking up from?
            </span>
          </button>

          <div className="quick-actions-grid">
            {quickActions.map((q) => (
              <button
                key={q.label}
                type="button"
                className="quick-action-btn"
                onClick={q.onClick}
                style={{ background: "var(--white)", border: "1px solid var(--line)", borderRadius: 16, padding: "14px 8px", textAlign: "center" }}
              >
                <div style={{ width: 34, height: 34, borderRadius: 10, background: q.bg, color: q.color, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 8px" }}>
                  <Icon name={q.icon} size={17} />
                </div>
                <div style={{ fontSize: 11, fontWeight: 600 }}>{q.label}</div>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePromoClick}
            className="home-promo-card"
            style={{
              margin: "16px 22px 0",
              borderRadius: 18,
              padding: 18,
              background: "var(--green-dark)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              width: "calc(100% - 44px)",
              border: "none",
              textAlign: "left",
            }}
          >
            <div>
              <div style={{ fontFamily: "var(--font-display)", fontWeight: 600, fontSize: 14, color: "white" }}>
                {promo.promoTitle}
              </div>
              <div style={{ fontSize: 11.5, color: "#DFF3E7", marginTop: 3 }}>
                {promo.promoSubtitle}
              </div>
            </div>
            <div style={{ background: "rgba(255,255,255,0.18)", borderRadius: 10, padding: "8px 12px", fontWeight: 800, fontSize: 13, color: "white", flexShrink: 0 }}>
              {promo.promoPercentLabel}
            </div>
          </button>
        </div>

        <div className="split-map">
          <MapBlock badge="● Live riders nearby" showRoute={false} showNearbyRiders autoLocateUser />
        </div>
      </div>

      <SectionTitle title="Recent deliveries" action="My Deliveries →" onAction={() => navigate("/customer/orders")} />
      {recents === null ? (
        <div className="loading-center" style={{ padding: 24 }}>
          <div className="spinner" />
        </div>
      ) : recents.length === 0 ? (
        <div className="muted" style={{ padding: "8px 22px 24px", fontSize: 13 }}>
          No deliveries yet. Tap <strong>Send package</strong> above to create your first delivery.
        </div>
      ) : (
        <div className="list-grid">
          {recents.map((r) => {
            const amount = typeof r.amount === "number" ? r.amount : parseFloat(String(r.amount)) || 0;
            return (
              <button
                key={r.id}
                type="button"
                className="row-list-item home-recent-card"
                onClick={() => navigate("/customer/orders")}
              >
                <div className="icon">{initialsOf(r.route.split("→")[1] || r.route) || "SS"}</div>
                <div className="meta">
                  <div className="title">{r.route}</div>
                  <div className="sub">
                    {r.trackingNumber ? `#${r.trackingNumber} · ` : ""}
                    {formatCedis(amount)} · {formatDateTime(r.when)}
                  </div>
                  {r.deliveryType === "scheduled" && (r.scheduledLabel || r.scheduledAt) && (
                    <div className="scheduled-inline-note">
                      <Icon name="calendar" size={12} color="var(--green-dark)" />
                      <span>Scheduled pickup: {r.scheduledLabel || formatScheduledWindow(r.scheduledAt)}</span>
                    </div>
                  )}
                </div>
                <StatusBadge label={r.status} tone={statusTone[r.status] ?? "gray"} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
