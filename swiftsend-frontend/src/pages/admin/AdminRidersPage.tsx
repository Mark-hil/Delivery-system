import React, { useEffect, useState } from "react";
import { StatusBadge, BadgeTone } from "@/components/Primitives";
import { DataTable, Column, IconAction } from "@/components/AdminWidgets";
import { FormModal, FormField } from "@/components/FormModal";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { AdminRiderRow } from "@/services/mockApi";
import { PolicyAuditModal } from "@/components/PolicyAuditModal";
import { AdminRecordDetail, AdminRecordModal } from "@/components/AdminRecordModal";
import { ProfileAvatar } from "@/components/ProfilePhoto";

const fields: FormField[] = [
  { key: "name", label: "Full name", type: "text" },
  { key: "phone", label: "Phone number", type: "text" },
  { key: "email", label: "Email", type: "text", inputType: "email" },
  { key: "plateNumber", label: "Plate number", type: "text" },
  { key: "vehicleType", label: "Vehicle type", type: "select", options: ["bike", "car", "van", "truck"] },
];

const docTones: Record<string, BadgeTone> = { Verified: "green", Expired: "red", Submitted: "gray" };
const approvalTones: Record<string, BadgeTone> = { Approved: "green", Suspended: "red", Pending: "orange" };

function isSafeMediaUri(uri: string | null): uri is string {
  if (!uri || uri.startsWith("mock://")) return false;
  try {
    return new URL(uri).protocol === "https:";
  } catch {
    return false;
  }
}

export const AdminRidersPage: React.FC = () => {
  const { toast, confirm } = useUI();
  const [riders, setRiders] = useState<AdminRiderRow[] | null>(null);
  const [editRow, setEditRow] = useState<AdminRiderRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [policyRow, setPolicyRow] = useState<AdminRiderRow | null>(null);
  const [viewing, setViewing] = useState<{ name: string; details: AdminRecordDetail[] | null; loading: boolean } | null>(null);

  const load = () => api.fetchAdminRiders().then(setRiders);
  useEffect(() => {
    load();
  }, []);

  const approve = async (row: AdminRiderRow) => {
    try {
      await api.setRiderApproval(row.id, "Approved");
      await load();
      toast(`${row.name} approved and reactivated.`);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not approve rider.");
    }
  };
  const suspend = async (row: AdminRiderRow) => {
    try {
      await api.setRiderApproval(row.id, "Suspended");
      await load();
      toast(`${row.name} deactivated. Delivery and earnings history is retained.`);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not deactivate rider.");
    }
  };
  const verifyDocs = async (row: AdminRiderRow) => {
    try {
      await api.adminVerifyRiderDocuments(row.id);
      await load();
      toast(`${row.name}'s documents were re-verified.`);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not verify rider documents.");
    }
  };
  const remove = async (row: AdminRiderRow) => {
    const ok = await confirm({
      title: "Delete rider",
      message: `Remove ${row.name} from the platform? This cannot be undone.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.deleteAdminRider(row.id, row.userId);
      toast("Rider deleted.");
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not delete rider.");
    }
  };
  const save = async (values: Record<string, any>) => {
    if (!editRow) return;
    setSaving(true);
    try {
      await api.updateAdminRider(editRow.id, values);
      await load();
      setEditRow(null);
      toast("Rider updated.");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save rider changes.");
    } finally {
      setSaving(false);
    }
  };

  const view = async (row: AdminRiderRow) => {
    setViewing({ name: row.name, details: null, loading: true });
    try {
      const rider = await api.fetchAdminRiderDetails(row.id);
      const details: AdminRecordDetail[] = [
        { label: "Name", value: rider.user.fullName },
        { label: "Email", value: rider.user.email },
        { label: "Phone", value: rider.user.phone },
        { label: "Account status", value: rider.user.status },
        { label: "Vehicle", value: `${rider.vehicleType} · ${rider.plateNumber}` },
        { label: "Approval", value: rider.approvalStatus },
        { label: "Rating / trips", value: `${rider.rating} · ${rider.trips}` },
        { label: "Online", value: rider.isOnline ? "Yes" : "No" },
        {
          label: "Face photo",
          value: isSafeMediaUri(rider.facePhotoUri)
            ? <a href={rider.facePhotoUri} target="_blank" rel="noreferrer">View selfie</a>
            : rider.facePhotoUri ? "Unavailable or demo placeholder" : "Not provided",
        },
        ...rider.documents.map((document) => ({
          label: document.label,
          value: isSafeMediaUri(document.uri)
            ? <a href={document.uri} target="_blank" rel="noreferrer">
                {document.isVerified ? "Verified · view document" : "View submitted document"}
              </a>
            : document.uri ? "Unavailable or demo placeholder" : "Missing",
        })),
      ];
      setViewing({ name: row.name, details, loading: false });
    } catch (error) {
      setViewing(null);
      toast(error instanceof Error ? error.message : "Could not load rider details.");
    }
  };

  if (!riders) return <div className="loading-center"><div className="spinner" /></div>;

  const columns: Column<AdminRiderRow>[] = [
    {
      key: "face",
      header: "Photo",
      render: (r) => (
        <ProfileAvatar
          name={r.name}
          photoUrl={r.facePhotoUri && !r.facePhotoUri.startsWith("mock://") ? r.facePhotoUri : null}
          size={34}
        />
      ),
    },
    { key: "name", header: "Rider", render: (r) => r.name },
    { key: "vehicle", header: "Vehicle", render: (r) => r.vehicle },
    {
      key: "safety",
      header: "Safety",
      render: (r) => (
        <StatusBadge
          label={r.facePhotoUri ? "Face + documents" : "Documents only"}
          tone={r.facePhotoUri ? "green" : "orange"}
        />
      ),
    },
    { key: "docsStatus", header: "Documents", render: (r) => <StatusBadge label={r.docsStatus} tone={docTones[r.docsStatus]} /> },
    { key: "approvalStatus", header: "Approval", render: (r) => <StatusBadge label={r.approvalStatus} tone={approvalTones[r.approvalStatus]} /> },
    { key: "rating", header: "Rating", render: (r) => String(r.rating) },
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
      header: "Actions",
      render: (r) => (
        <div className="table-actions">
          <IconAction icon="view" title="View rider details and documents" onClick={() => view(r)} />
          <IconAction icon="edit" title="Edit rider" onClick={() => setEditRow(r)} />
          <IconAction icon="delete" title="Delete rider" onClick={() => remove(r)} />
          {r.approvalStatus !== "Approved" && (
            <IconAction icon="approve" title="Approve rider" onClick={() => approve(r)} />
          )}
          {r.approvalStatus !== "Suspended" && (
            <IconAction icon="pause" color="var(--warning)" title="Deactivate rider" onClick={() => suspend(r)} />
          )}
          <IconAction icon="shield" color="var(--blue)" title="Re-verify documents" onClick={() => verifyDocs(r)} />
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="admin-topbar">
        <div>
          <h2>Riders</h2>
          <div className="sub">{riders.length} riders on the platform</div>
        </div>
      </div>

      <DataTable columns={columns} rows={riders} />

      <FormModal
        visible={!!editRow}
        title="Edit rider"
        fields={fields}
        initialValues={editRow ? { ...editRow, name: editRow.name } : {}}
        onClose={() => setEditRow(null)}
        onSubmit={(values) => save({
          fullName: values.name,
          phone: values.phone,
          email: values.email,
          plateNumber: values.plateNumber,
          vehicleType: values.vehicleType,
        })}
        loading={saving}
      />
      <PolicyAuditModal name={policyRow?.name ?? ""} acceptances={policyRow?.policyAcceptances} onClose={() => setPolicyRow(null)} />
      <AdminRecordModal
        visible={Boolean(viewing)}
        title={viewing ? `Rider details · ${viewing.name}` : "Rider details"}
        details={viewing?.details ?? null}
        loading={viewing?.loading}
        onClose={() => setViewing(null)}
      />
    </div>
  );
};
