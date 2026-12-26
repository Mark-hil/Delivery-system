import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { KpiCard, Panel, BarChart, ShareMeterList, DataTable, Column } from "@/components/AdminWidgets";
import { Icon } from "@/components/Icon";
import { StatusBadge, BadgeTone } from "@/components/Primitives";
import * as api from "@/services/mockApi";
import { formatCedis } from "@/utils/formatters";

type Overview = api.AdminOverviewData;
type Delivery = api.AdminDeliveryRow;

const statusTones: Record<string, BadgeTone> = {
  "In transit": "blue",
  Arriving: "purple",
  Pending: "gray",
  Delivered: "green",
  Cancelled: "red",
};

export const AdminDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [ov, dels] = await Promise.all([
        api.fetchAdminOverview(),
        api.fetchAdminDeliveries(),
      ]);
      setOverview(ov);
      setDeliveries(dels);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!overview) {
    return (
      <div className="loading-center">
        <div className="spinner" />
        Loading dashboard metrics…
      </div>
    );
  }

  const columns: Column<Delivery>[] = [
    {
      key: "trackingNumber",
      header: "Tracking #",
      render: (r) => (
        <button
          type="button"
          className="tracking-pill-btn"
          onClick={() => navigate(`/admin/deliveries?tracking=${encodeURIComponent(r.trackingNumber)}`)}
        >
          {r.trackingNumber}
        </button>
      ),
    },
    {
      key: "customerName",
      header: "Customer",
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.customerName}</div>
          <div className="muted" style={{ fontSize: 11 }}>{r.customerPhone}</div>
        </div>
      ),
    },
    { key: "route", header: "Route", render: (r) => r.route },
    { key: "rider", header: "Rider", render: (r) => r.rider },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge label={r.status} tone={statusTones[r.status] ?? "gray"} />,
    },
    { key: "amount", header: "Amount", render: (r) => <strong>{formatCedis(r.amount)}</strong> },
  ];

  const totalDeliveriesCount = overview.statusBreakdown.reduce((s, item) => s + item.count, 0) || 1;
  const statusItems = overview.statusBreakdown
    .filter((s) => s.count > 0)
    .map((s) => ({
      label: s.label,
      count: s.count,
      pct: Math.round((s.count / totalDeliveriesCount) * 100),
      color: s.color,
    }));

  return (
    <div className="admin-page">
      <div className="admin-topbar">
        <div>
          <h2>Admin Dashboard</h2>
          <div className="sub">Real-time platform performance, revenue split &amp; dispatch activity</div>
        </div>
        <div className="admin-topbar-actions">
          <button
            type="button"
            className="filter-chip"
            onClick={load}
            disabled={refreshing}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Icon name="refresh" size={13} />
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          <button
            type="button"
            className="add-btn"
            onClick={() => navigate("/admin/payments")}
          >
            View Payments →
          </button>
        </div>
      </div>

      {/* Revenue Separation Row */}
      <div className="revenue-hero-grid">
        <KpiCard
          highlight="green"
          icon={<Icon name="payments" size={18} color="var(--green-dark)" />}
          label="SwiftSend Revenue"
          value={formatCedis(overview.swiftSendRevenue)}
          subtitle="Platform fees & commission earned from completed payments"
          delta={`Today: ${formatCedis(overview.swiftSendRevenueToday)}`}
        />
        <KpiCard
          highlight="black"
          icon={<Icon name="deliveries" size={18} />}
          label="Delivery Revenue"
          value={formatCedis(overview.deliveryRevenue)}
          subtitle={`Gross delivery transactions (${overview.successfulTxCount} paid)`}
          delta={`Today: ${formatCedis(overview.deliveryRevenueToday)}`}
        />
      </div>

      {/* Operational KPIs */}
      <div className="kpi-row">
        <KpiCard
          icon={<Icon name="users" size={18} />}
          label="Total Users"
          value={overview.totalUsers.toLocaleString()}
          subtitle="Registered customers"
        />
        <KpiCard
          icon={<Icon name="rider" size={18} />}
          label="Total Riders"
          value={overview.totalRiders.toLocaleString()}
          subtitle="Onboarded fleet"
        />
        <KpiCard
          icon={<Icon name="deliveries" size={18} />}
          label="Active Deliveries"
          value={String(overview.activeDeliveries)}
          delta="Live dispatch"
          deltaColor="var(--blue)"
        />
        <KpiCard
          icon={<Icon name="approve" size={18} />}
          label="Completed Deliveries"
          value={overview.completedDeliveries.toLocaleString()}
          delta={`Today: ${overview.completedToday}`}
        />
      </div>

      {/* Charts Row */}
      <div className="chart-row">
        <Panel
          title="Daily deliveries — last 7 days"
          subtitle="Calculated from recorded delivery timestamps"
        >
          <BarChart
            values={overview.dailyDeliveries}
            items={overview.dailySeries.map((d) => ({
              label: d.label,
              value: d.count,
              tooltip: `${d.label}: ${d.count} deliveries · ${formatCedis(d.deliveryRevenue)}`,
            }))}
          />
        </Panel>

        <Panel
          title="Popular drop-off areas"
          subtitle="Distribution across active delivery zones"
        >
          <ShareMeterList items={overview.locationShare} emptyText="No delivery destinations recorded yet." />
        </Panel>
      </div>

      {/* Secondary Analytics & Financial Summary */}
      <div className="chart-row" style={{ paddingTop: 0 }}>
        <Panel
          title="Delivery status breakdown"
          subtitle="Current pipeline across all recorded orders"
        >
          <ShareMeterList items={statusItems} emptyText="No deliveries recorded yet." />
        </Panel>

        <Panel
          title="Transaction summary"
          subtitle="Derived directly from payment records"
          action={
            <button type="button" className="link-text" style={{ background: "none", border: "none", fontSize: 12 }} onClick={() => navigate("/admin/payments")}>
              Manage →
            </button>
          }
        >
          <div className="kv-row">
            <span className="k">Gross Delivery Revenue</span>
            <span className="v">{formatCedis(overview.deliveryRevenue)}</span>
          </div>
          <div className="kv-row">
            <span className="k">SwiftSend Net Platform Revenue</span>
            <span className="v" style={{ color: "var(--green-dark)" }}>{formatCedis(overview.swiftSendRevenue)}</span>
          </div>
          <div className="kv-row">
            <span className="k">Rider Payouts (Processed/Paid)</span>
            <span className="v">{formatCedis(overview.totalRiderPayouts)}</span>
          </div>
          <div className="kv-row">
            <span className="k">Refunds (Pending/Processed)</span>
            <span className="v" style={{ color: overview.totalRefunds > 0 ? "var(--danger)" : undefined }}>
              {formatCedis(overview.totalRefunds)}
            </span>
          </div>
        </Panel>
      </div>

      <div className="admin-section-header">
        <div>
          <h3>Recent deliveries</h3>
          <span className="muted" style={{ fontSize: 12 }}>Showing latest {Math.min(10, deliveries.length)} of {deliveries.length} records</span>
        </div>
        <button
          type="button"
          className="link-text"
          style={{ background: "none", border: "none", fontSize: 12.5 }}
          onClick={() => navigate("/admin/deliveries")}
        >
          All deliveries →
        </button>
      </div>
      <DataTable columns={columns} rows={deliveries.slice(0, 10)} />
    </div>
  );
};
