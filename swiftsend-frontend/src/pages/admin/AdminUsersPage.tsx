import React, { useEffect, useState } from "react";
import { StatusBadge } from "@/components/Primitives";
import { DataTable, Column, AddButton, IconAction } from "@/components/AdminWidgets";
import { FormModal, FormField } from "@/components/FormModal";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { AdminUserRow } from "@/services/mockApi";
import { PolicyAuditModal } from "@/components/PolicyAuditModal";
import { AdminRecordDetail, AdminRecordModal } from "@/components/AdminRecordModal";

const fields: FormField[] = [
  { key: "name", label: "Full name", type: "text" },
  { key: "phone", label: "Phone number", type: "text" },
  { key: "email", label: "Email", type: "text", inputType: "email" },
  { key: "status", label: "Status", type: "select", options: ["Active", "Suspended"] },
];

export const AdminUsersPage: React.FC = () => {
  const { toast, confirm } = useUI();
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [modal, setModal] = useState<{ mode: "add" | "edit"; row?: AdminUserRow } | null>(null);
  const [saving, setSaving] = useState(false);
  const [policyRow, setPolicyRow] = useState<AdminUserRow | null>(null);
  const [viewing, setViewing] = useState<{ name: string; details: AdminRecordDetail[] | null; loading: boolean } | null>(null);

  const load = () => api.fetchAdminUsers().then(setUsers);
  useEffect(() => {
    load();
  }, []);

  const save = async (values: Record<string, any>) => {
    setSaving(true);
    try {
      if (modal?.mode === "add") {
        await api.createAdminUser({ name: values.name, phone: values.phone, email: values.email, status: values.status ?? "Active" });
        toast("User added.");
      } else if (modal?.row) {
        await api.updateAdminUser(modal.row.id, values);
        toast("User updated.");
      }
      await load();
      setModal(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save user changes.");
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (row: AdminUserRow) => {
    try {
      await api.toggleAdminUserStatus(row.id);
      await load();
      toast(`User ${row.status === "Active" ? "suspended" : "reactivated"}.`);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update user status.");
    }
  };

  const remove = async (row: AdminUserRow) => {
    const ok = await confirm({ title: "Delete user", message: `Remove ${row.name}? This can't be undone.`, confirmLabel: "Delete", destructive: true });
    if (!ok) return;
    try {
      await api.deleteAdminUser(row.id);
      toast("User deleted.");
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not delete user.");
    }
  };

  const view = async (row: AdminUserRow) => {
    setViewing({ name: row.name, details: null, loading: true });
    try {
      const user = await api.fetchAdminUserDetails(row.id);
      setViewing({
        name: row.name,
        loading: false,
        details: [
          { label: "Full name", value: user.fullName },
          { label: "Email", value: user.email },
          { label: "Phone", value: user.phone },
          { label: "Role", value: user.role },
          { label: "Account status", value: user.status },
          { label: "Joined", value: new Date(user.createdAt).toLocaleString() },
          { label: "Delivery count", value: row.deliveries },
          { label: "Recent delivery records", value: user.customerProfile?.deliveries?.length ?? 0 },
          { label: "Wallet balance", value: user.customerProfile?.walletBalance ?? "—" },
        ],
      });
    } catch (error) {
      setViewing(null);
      toast(error instanceof Error ? error.message : "Could not load user details.");
    }
  };

  if (!users) return <div className="loading-center"><div className="spinner" /></div>;

  const columns: Column<AdminUserRow>[] = [
    { key: "name", header: "User", render: (r) => r.name },
    { key: "phone", header: "Phone", render: (r) => r.phone },
    { key: "deliveries", header: "Deliveries", render: (r) => String(r.deliveries) },
    { key: "joined", header: "Joined", render: (r) => r.joined },
    { key: "status", header: "Status", render: (r) => <StatusBadge label={r.status} tone={r.status === "Active" ? "green" : "red"} /> },
    {
      key: "policy",
      header: "Policy",
      render: (r) => (
        <button type="button" className="link-text" style={{ background: "none", border: "none", fontSize: 12 }} onClick={() => setPolicyRow(r)}>
          {r.policyAcceptances?.length ? `${r.policyAcceptances.length} accepted` : "View / missing"}
        </button>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <div className="table-actions">
          <IconAction icon="◉" title="View customer details" onClick={() => view(r)} />
          <IconAction icon="✎" title="Edit" onClick={() => setModal({ mode: "edit", row: r })} />
          <IconAction icon={r.status === "Active" ? "⏸" : "▶"} color="var(--warning)" title="Toggle status" onClick={() => toggleStatus(r)} />
          <IconAction icon="🗑" color="var(--danger)" title="Delete" onClick={() => remove(r)} />
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="admin-topbar">
        <div>
          <h2>Users</h2>
          <div className="sub">{users.length} registered customers</div>
        </div>
        <AddButton label="Add user" onClick={() => setModal({ mode: "add" })} />
      </div>

      <DataTable columns={columns} rows={users} />

      <FormModal
        visible={!!modal}
        title={modal?.mode === "add" ? "Add user" : "Edit user"}
        fields={fields}
        initialValues={modal?.row ?? { status: "Active" }}
        onClose={() => setModal(null)}
        onSubmit={save}
        loading={saving}
      />
      <PolicyAuditModal name={policyRow?.name ?? ""} acceptances={policyRow?.policyAcceptances} onClose={() => setPolicyRow(null)} />
      <AdminRecordModal
        visible={Boolean(viewing)}
        title={viewing ? `Customer details · ${viewing.name}` : "Customer details"}
        details={viewing?.details ?? null}
        loading={viewing?.loading}
        onClose={() => setViewing(null)}
      />
    </div>
  );
};
