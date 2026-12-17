import React from "react";

export const KpiCard: React.FC<{
  label: string;
  value: string;
  delta?: string;
  deltaColor?: string;
  subtitle?: string;
  icon?: string;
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

export const IconAction: React.FC<{ icon: string; color?: string; title: string; onClick: () => void }> = ({
  icon,
  color,
  title,
  onClick,
}) => (
  <button type="button" className="icon-action" style={color ? { color } : undefined} title={title} onClick={onClick}>
    {icon}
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
                <td key={c.key}>{c.render(row)}</td>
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
