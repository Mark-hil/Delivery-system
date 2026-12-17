import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { StatusBadge, BadgeTone } from "@/components/Primitives";
import { DataTable, Column, AddButton, IconAction } from "@/components/AdminWidgets";
import { FormModal, FormField } from "@/components/FormModal";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { AdminDeliveryRow, AdminDeliveryStatus } from "@/services/mockApi";
import { formatCedis } from "@/utils/formatters";

const statusOptions: AdminDeliveryStatus[] = ["Pending", "Arriving", "In transit", "Delivered", "Cancelled"];
const statusFilters = ["All", ...statusOptions] as const;

const tones: Record<string, BadgeTone> = {
  "In transit": "blue",
  Arriving: "purple",
  Pending: "gray",
  Delivered: "green",
  Cancelled: "red",
};

const fields: FormField[] = [
  { key: "customerName", label: "Customer name", type: "text" },
  { key: "customerPhone", label: "Customer phone number", type: "text", inputType: "tel" },
  { key: "route", label: "Route (e.g. Osu → East Legon)", type: "text" },
  { key: "rider", label: "Assigned rider", type: "text" },
  { key: "status", label: "Status", type: "select", options: statusOptions },
  { key: "amount", label: "Amount (GH₵)", type: "number" },
];

export const AdminDeliveriesPage: React.FC = () => {
  const { toast, confirm } = useUI();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rows, setRows] = useState<AdminDeliveryRow[] | null>(null);
  const [modal, setModal] = useState<{ mode: "add" | "edit"; row?: AdminDeliveryRow } | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<(typeof statusFilters)[number]>("All");
  const [search, setSearch] = useState<string>(() => searchParams.get("tracking") ?? "");

  const load = () => api.fetchAdminDeliveries().then(setRows);

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const trackingParam = searchParams.get("tracking");
    if (trackingParam) {
      setSearch(trackingParam);
    }
  }, [searchParams]);

  const save = async (values: Record<string, any>) => {
    setSaving(true);
    try {
      if (modal?.mode === "add") {
        await api.createAdminDelivery({
          customerName: values.customerName?.trim() || "Walk-in Customer",
          customerPhone: values.customerPhone?.trim() || "—",
          route: values.route?.trim() || "Accra → Accra",
          rider: values.rider?.trim() || "—",
          status: values.status ?? "Pending",
          amount: Number(values.amount) || 0,
        });
        toast("Delivery created.");
      } else if (modal?.row) {
        await api.updateAdminDeliveryStatus(modal.row.id, values.status);
        await api.reassignAdminDelivery(modal.row.id, values.rider);
        toast("Delivery updated.");
      }
      await load();
      setModal(null);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: AdminDeliveryRow) => {
    const ok = await confirm({
      title: "Delete delivery",
      message: `Remove delivery ${row.trackingNumber}?`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    await api.deleteAdminDelivery(row.id);
    toast("Delivery deleted.");
    load();
  };

  const filtered = useMemo(() => {
    if (!rows) return [];
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "All" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.trackingNumber.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.route.toLowerCase().includes(q) ||
        r.rider.toLowerCase().includes(q)
      );
    });
  }, [rows, statusFilter, search]);

  if (!rows) {
    return (
      <div className="loading-center">
        <div className="spinner" />
      </div>
    );
  }

  const columns: Column<AdminDeliveryRow>[] = [
    {
      key: "trackingNumber",
      header: "Tracking Number",
      render: (r) => <span className="tracking-code-badge">{r.trackingNumber}</span>,
    },
    {
      key: "customerName",
      header: "Customer Name",
      render: (r) => <span style={{ fontWeight: 600 }}>{r.customerName}</span>,
    },
    {
      key: "customerPhone",
      header: "Customer Phone",
      render: (r) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{r.customerPhone}</span>,
    },
    { key: "route", header: "Route", render: (r) => r.route },
    { key: "rider", header: "Rider", render: (r) => r.rider },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge label={r.status} tone={tones[r.status] ?? "gray"} />,
    },
    { key: "amount", header: "Amount", render: (r) => <strong>{formatCedis(r.amount)}</strong> },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <div className="table-actions">
          <IconAction icon="✎" title="Edit" onClick={() => setModal({ mode: "edit", row: r })} />
          <IconAction icon="🗑" color="var(--danger)" title="Delete" onClick={() => remove(r)} />
        </div>
      ),
    },
  ];

  const highlightedId =
    searchParams.get("tracking") && filtered.length === 1 ? filtered[0].id : null;

  return (
    <div className="admin-page">
      <div className="admin-topbar">
        <div>
          <h2>Deliveries</h2>
          <div className="sub">
            Showing {filtered.length} of {rows.length} delivery records
          </div>
        </div>
        <div className="admin-topbar-actions">
          <input
            type="search"
            className="admin-search"
            placeholder="Search tracking #, customer, phone…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (searchParams.get("tracking")) {
                setSearchParams({});
              }
            }}
          />
          <button type="button" className="filter-chip" onClick={load}>
            ↻ Refresh
          </button>
          <AddButton label="New delivery" onClick={() => setModal({ mode: "add" })} />
        </div>
      </div>

      <div className="filter-row">
        {statusFilters.map((s) => (
          <button
            key={s}
            type="button"
            className={`filter-chip ${statusFilter === s ? "selected" : ""}`}
            onClick={() => setStatusFilter(s)}
          >
            {s}
          </button>
        ))}
      </div>

      <DataTable columns={columns} rows={filtered} highlightId={highlightedId} />

      <FormModal
        visible={!!modal}
        title={modal?.mode === "add" ? "New delivery" : "Edit delivery"}
        fields={fields}
        initialValues={modal?.row ?? { status: "Pending" }}
        onClose={() => setModal(null)}
        onSubmit={save}
        loading={saving}
      />
    </div>
  );
};
