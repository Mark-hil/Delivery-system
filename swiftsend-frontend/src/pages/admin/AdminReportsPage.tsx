import React, { useEffect, useState } from "react";
import { Panel, BarChart, KpiCard } from "@/components/AdminWidgets";
import { Icon } from "@/components/Icon";
import * as api from "@/services/mockApi";
import { formatCedis } from "@/utils/formatters";

export const AdminReportsPage: React.FC = () => {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.fetchAdminReports>> | null>(null);
  const [overview, setOverview] = useState<api.AdminOverviewData | null>(null);

  useEffect(() => {
    Promise.all([api.fetchAdminReports(), api.fetchAdminOverview()]).then(([rep, ov]) => {
      setData(rep);
      setOverview(ov);
    });
  }, []);

  if (!data || !overview) {
    return (
      <div className="loading-center">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="admin-page">
      <div className="admin-topbar">
        <div>
          <h2>Reports &amp; Analytics</h2>
          <div className="sub">Separated SwiftSend vs. Delivery revenue, top riders &amp; customer activity</div>
        </div>
      </div>

      <div className="revenue-hero-grid">
        <KpiCard
          highlight="green"
          icon={<Icon name="payments" size={18} color="var(--green-dark)" />}
          label="SwiftSend Revenue"
          value={formatCedis(overview.swiftSendRevenue)}
          subtitle="Platform commissions & service fees"
        />
        <KpiCard
          highlight="black"
          icon={<Icon name="deliveries" size={18} />}
          label="Delivery Revenue"
          value={formatCedis(overview.deliveryRevenue)}
          subtitle="Total customer delivery payments"
        />
      </div>

      <div className="chart-row">
        <Panel title="Delivery revenue — 6 months" subtitle="Monthly gross delivery payments">
          <BarChart
            values={data.revenueTrend}
            items={data.monthlySeries.map((m) => ({
              label: m.label,
              value: m.deliveryRevenue,
              tooltip: `${m.label}: ${formatCedis(m.deliveryRevenue)}`,
            }))}
            valueFormatter={(v) => `₵${Math.round(v)}`}
          />
        </Panel>
        <Panel title="SwiftSend revenue — 6 months" subtitle="Monthly platform earnings">
          <BarChart
            light
            values={data.monthlySeries.map((m) => m.swiftSendRevenue)}
            items={data.monthlySeries.map((m) => ({
              label: m.label,
              value: m.swiftSendRevenue,
              tooltip: `${m.label}: ${formatCedis(m.swiftSendRevenue)}`,
            }))}
            valueFormatter={(v) => `₵${Math.round(v)}`}
          />
        </Panel>
      </div>

      <div className="chart-row" style={{ paddingTop: 0 }}>
        <Panel title="Top riders" subtitle="Ranked by completed delivery volume">
          {data.topRiders.length === 0 ? (
            <div className="chart-empty">No rider trips recorded yet.</div>
          ) : (
            data.topRiders.map((r, i) => (
              <div key={r.name} className="kv-row">
                <span className="k">
                  {i + 1}. {r.name}
                </span>
                <span className="v">{formatCedis(r.amount)}</span>
              </div>
            ))
          )}
        </Panel>
        <Panel title="Top customers" subtitle="Ranked by delivery orders">
          {data.topCustomers.length === 0 ? (
            <div className="chart-empty">No customer deliveries recorded yet.</div>
          ) : (
            data.topCustomers.map((c, i) => (
              <div key={c.name} className="kv-row">
                <span className="k">
                  {i + 1}. {c.name}
                </span>
                <span className="v">{c.deliveries} deliveries</span>
              </div>
            ))
          )}
        </Panel>
      </div>
    </div>
  );
};
