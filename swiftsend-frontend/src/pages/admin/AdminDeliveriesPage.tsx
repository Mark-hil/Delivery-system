import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { StatusBadge, BadgeTone } from "@/components/Primitives";
import { Icon } from "@/components/Icon";
import { DataTable, Column, AddButton, IconAction } from "@/components/AdminWidgets";
import { FormModal, FormField } from "@/components/FormModal";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { AdminDeliveryRow, AdminDeliveryStatus } from "@/services/mockApi";
import { AdminRiderRow } from "@/services/mockApi";
import { AdminRecordDetail, AdminRecordModal } from "@/components/AdminRecordModal";
import { formatCedis } from "@/utils/formatters";
import { formatScheduledWindow } from "@/utils/schedule";

const statusOptions: AdminDeliveryStatus[] = ["Pending", "Arriving", "In transit", "Delivered", "Cancelled"];
const statusFilters = ["Not cancelled", "All", ...statusOptions] as const;

const tones: Record<string, BadgeTone> = {
  "In transit": "blue",
  Arriving: "purple",
  Pending: "gray",
  Delivered: "green",
  Cancelled: "red",
};

const createFields: FormField[] = [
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
  const [riders, setRiders] = useState<AdminRiderRow[]>([]);
  const [modal, setModal] = useState<{ mode: "add" | "edit"; row?: AdminDeliveryRow } | null>(null);
  const [viewing, setViewing] = useState<{ trackingNumber: string; details: AdminRecordDetail[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<(typeof statusFilters)[number]>("Not cancelled");
  const [search, setSearch] = useState<string>(() => searchParams.get("tracking") ?? "");

  const load = async () => {
    const [deliveries, riderRows] = await Promise.all([api.fetchAdminDeliveries(), api.fetchAdminRiders()]);
    setRows(deliveries);
    setRiders(riderRows);
  };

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
        await api.updateAdminDelivery(modal.row.id, {
          status: values.status,
          riderId: values.riderId || null,
        });
        toast("Delivery updated.");
      }
      await load();
      setModal(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save delivery changes.");
    } finally {
      setSaving(false);
    }
  };

  const cancel = async (row: AdminDeliveryRow) => {
    const ok = await confirm({
      title: "Cancel delivery",
      message: `Cancel delivery ${row.trackingNumber}? Its record will remain available in the Cancelled filter.`,
      confirmLabel: "Cancel delivery",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.cancelAdminDelivery(row.id);
      toast("Delivery cancelled.");
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not cancel delivery.");
    }
  };

  const edit = (row: AdminDeliveryRow) => {
    const assignedRider = row.riderId
      ? riders.find((rider) => rider.id === row.riderId)
      : riders.find((rider) => rider.name.split(" ")[0] === row.rider.split(" ")[0]);
    setModal({
      mode: "edit",
      row: { ...row, riderId: assignedRider?.id ?? row.riderId ?? null },
    });
  };

  const view = (row: AdminDeliveryRow) => {
    const scheduledPickup =
      row.deliveryType === "scheduled" && (row.scheduledLabel || row.scheduledAt)
        ? row.scheduledLabel || formatScheduledWindow(row.scheduledAt)
        : null;
    setViewing({
      trackingNumber: row.trackingNumber,
      details: [
        { label: "Tracking number", value: row.trackingNumber },
        { label: "Status", value: row.status },
        { label: "Delivery type", value: row.deliveryType === "scheduled" ? "Scheduled" : "Immediate" },
        ...(scheduledPickup ? [{ label: "Scheduled pickup", value: scheduledPickup }] : []),
        { label: "Customer", value: row.customerName },
        { label: "Customer phone", value: row.customerPhone },
        { label: "Pickup", value: row.pickupAddress ?? row.route.split(" → ")[0] },
        { label: "Drop-off", value: row.dropoffAddress ?? row.route.split(" → ")[1] },
        { label: "Rider", value: row.rider },
        { label: "Amount", value: formatCedis(row.amount) },
        { label: "Created", value: row.createdAt ? new Date(row.createdAt).toLocaleString() : "—" },
      ],
    });
  };

  const filtered = useMemo(() => {
    if (!rows) return [];
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter === "Not cancelled" && r.status === "Cancelled") return false;
      if (
        statusFilter !== "All" &&
        statusFilter !== "Not cancelled" &&
        r.status !== statusFilter
      ) {
        return false;
      }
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
    {
      key: "route",
      header: "Route",
      render: (r) => (
        <div>
          <div>{r.route}</div>
          {r.deliveryType === "scheduled" && (r.scheduledLabel || r.scheduledAt) && (
            <div className="scheduled-inline-note">
              <Icon name="calendar" size={11} color="var(--green-dark)" />
              <span>{r.scheduledLabel || formatScheduledWindow(r.scheduledAt)}</span>
            </div>
          )}
        </div>
      ),
    },
    { key: "rider", header: "Rider", render: (r) => r.rider },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge label={r.status} tone={tones[r.status] ?? "gray"} />,
    },
    { key: "amount", header: "Amount", render: (r) => <strong>{formatCedis(r.amount)}</strong> },
    {
      key: "actions",
      header: "Actions",
      render: (r) => (
        <div className="table-actions">
          <IconAction icon="view" title="View delivery details" onClick={() => view(r)} />
          <IconAction icon="edit" title="Edit delivery status or rider" onClick={() => edit(r)} />
          {r.status !== "Delivered" && r.status !== "Cancelled" && (
            <IconAction icon="cancel" title="Cancel delivery" onClick={() => cancel(r)} />
          )}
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
            id="admin-deliveries-search"
            name="adminDeliveriesSearch"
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
          <button type="button" className="filter-chip" onClick={load} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icon name="refresh" size={13} /> Refresh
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
        fields={modal?.mode === "edit" ? [
          { key: "status", label: "Status", type: "select", options: statusOptions },
          {
            key: "riderId",
            label: "Assigned rider",
            type: "select",
            options: ["", ...riders.map((rider) => rider.id)],
            optionLabels: { "": "Unassigned", ...Object.fromEntries(riders.map((rider) => [rider.id, rider.name])) },
          },
        ] : createFields}
        initialValues={modal?.mode === "edit" && modal.row
          ? { status: modal.row.status, riderId: modal.row.riderId ?? "" }
          : { status: "Pending" }}
        onClose={() => setModal(null)}
        onSubmit={save}
        loading={saving}
      />
      <AdminRecordModal
        visible={Boolean(viewing)}
        title={viewing ? `Delivery · ${viewing.trackingNumber}` : "Delivery"}
        details={viewing?.details ?? null}
        onClose={() => setViewing(null)}
      />
    </div>
  );
};
