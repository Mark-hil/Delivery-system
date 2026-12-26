import React from "react";

export const KpiCard: React.FC<{
  label: string;
  value: string;
  delta?: string;
  deltaColor?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  highlight?: "green" | "black" | "default";
}> = ({ label, value, delta, deltaColor, subtitle, icon, highlight = "default" }) => (
  <div className={`kpi-card kpi-${highlight}`}>
    <div className="kpi-head">
      <div className="label">{label}</div>
      {icon && <span className="kpi-icon">{icon}</span>}
    </div>
    <div className="value">{value}</div>
    {subtitle && <div className="kpi-sub">{subtitle}</div>}
    {delta && (
      <div className="delta" style={deltaColor ? { color: deltaColor } : undefined}>
        {delta}
      </div>
    )}
  </div>
);

export const Panel: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, action, children }) => (
  <div className="panel">
    <div className="panel-head">
      <div>
        <h3>{title}</h3>
        {subtitle && <div className="panel-sub">{subtitle}</div>}
      </div>
      {action}
    </div>
    {children}
  </div>
);

export interface BarDatum {
  label: string;
  value: number;
  tooltip?: string;
}

export const BarChart: React.FC<{
  values: number[];
  items?: BarDatum[];
  light?: boolean;
  valueFormatter?: (v: number) => string;
}> = ({ values, items, light, valueFormatter }) => {
  const series: BarDatum[] = items ?? values.map((v, i) => ({ label: `D${i + 1}`, value: v }));
  const max = Math.max(...series.map((s) => s.value), 1);
  const allZero = series.every((s) => s.value === 0);

  return (
    <div>
      {allZero ? (
        <div className="chart-empty">No activity recorded in this period yet.</div>
      ) : (
        <div className="bars-labeled">
          {series.map((item, i) => {
            const pct = item.value > 0 ? Math.max(8, (item.value / max) * 100) : 3;
            const formatted = valueFormatter ? valueFormatter(item.value) : String(item.value);
            return (
              <div key={`${item.label}-${i}`} className="bar-col" title={item.tooltip ?? `${item.label}: ${formatted}`}>
                <div className="bar-val">{item.value > 0 ? formatted : ""}</div>
                <div className="bar-track">
                  <div
                    className={`bar ${light ? "light" : ""} ${item.value === 0 ? "zero" : ""}`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <div className="bar-lbl">{item.label}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ShareMeterList: React.FC<{
  items: Array<{ label: string; count: number; pct: number; color: string }>;
  emptyText?: string;
}> = ({ items, emptyText = "No location data yet." }) => {
  if (items.length === 0) {
    return <div className="chart-empty">{emptyText}</div>;
  }
  return (
    <div className="share-list">
      {items.map((item) => (
        <div key={item.label} className="share-item">
          <div className="share-item-top">
            <span className="share-item-label">
              <span className="legend-sw" style={{ background: item.color }} />
              {item.label}
            </span>
            <span className="share-item-meta">
              {item.count} · {item.pct}%
            </span>
          </div>
          <div className="share-track">
            <div className="share-fill" style={{ width: `${Math.max(4, item.pct)}%`, background: item.color }} />
          </div>
        </div>
      ))}
    </div>
  );
};

export const AddButton: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <button type="button" className="add-btn" onClick={onClick}>
    + {label}
  </button>
);

type AdminActionIconName = "view" | "edit" | "delete" | "cancel" | "approve" | "pause" | "play" | "shield";

const AdminActionIcon: React.FC<{ name: AdminActionIconName }> = ({ name }) => {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "view":
      return <svg {...common}><path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></svg>;
    case "edit":
      return <svg {...common}><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z" /></svg>;
    case "delete":
      return <svg {...common}><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 14h11l1-14M9 7V4h6v3" /></svg>;
    case "cancel":
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6m0-6-6 6" /></svg>;
    case "approve":
      return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>;
    case "pause":
      return <svg {...common}><path d="M9 6v12M15 6v12" /></svg>;
    case "play":
      return <svg {...common}><path d="m8 5 11 7-11 7V5Z" /></svg>;
    case "shield":
      return <svg {...common}><path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z" /><path d="m9 12 2 2 4-4" /></svg>;
  }
};

export const IconAction: React.FC<{
  icon: AdminActionIconName;
  color?: string;
  title: string;
  onClick: () => void;
}> = ({
  icon,
  color,
  title,
  onClick,
}) => (
  <button
    type="button"
    className={`icon-action icon-action--${icon}`}
    style={color ? { color } : undefined}
    title={title}
    aria-label={title}
    onClick={onClick}
  >
    <AdminActionIcon name={icon} />
  </button>
);

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T extends { id: string }>({
  columns,
  rows,
  highlightId,
}: {
  columns: Column<T>[];
  rows: T[];
  highlightId?: string | null;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
            {rows.map((row) => (
            <tr key={row.id} className={highlightId && row.id === highlightId ? "table-row-highlight" : undefined}>
              {columns.map((c) => (
                <td
                  key={c.key}
                  data-label={c.header || "Actions"}
                  data-actions={c.key === "actions" ? "true" : undefined}
                >
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} style={{ textAlign: "center", color: "var(--ink-soft)", padding: 28 }}>
                No matching records found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
