import React, { useCallback, useEffect, useState } from "react";
import { IconAction, AddButton } from "@/components/AdminWidgets";
import { FormModal, FormField } from "@/components/FormModal";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { PlatformSettings, AdminTeamRow, VehicleTariff, PromoCodeRule } from "@/services/mockApi";
import { formatCedis, formatDate } from "@/utils/formatters";
import { useAuth } from "@/context/AuthContext";
import { ProfilePhotoEditor } from "@/components/ProfilePhoto";

type SectionKey = "pricing" | "surge" | "areas" | "promo" | null;

const pricingFields: FormField[] = [
  { key: "serviceFee", label: "Service fee (GH₵)", type: "number" },
  { key: "riderCommissionPercent", label: "Rider commission (%)", type: "number" },
  { key: "minWithdrawalAmount", label: "Minimum rider withdrawal (GH₵)", type: "number" },
  { key: "withdrawalFee", label: "Rider withdrawal transfer fee (GH₵)", type: "number" },
  { key: "capDistanceKm", label: "Intra-city cap distance (km)", type: "number" },
];
const surgeFields: FormField[] = [
  { key: "surgeMultiplier", label: "Surge multiplier (e.g. 1.5)", type: "number" },
  { key: "peakHours", label: "Peak hours (HH:MM-HH:MM, comma-separated)", type: "text" },
];
const tariffFields: FormField[] = [
  { key: "baseFee", label: "Base fee (GH₵)", type: "number" },
  { key: "includedKm", label: "Included km", type: "number" },
  { key: "perKmRate", label: "Per km rate beyond included (GH₵)", type: "number" },
  { key: "minFee", label: "Minimum fee floor (GH₵)", type: "number" },
  { key: "maxFee", label: "Maximum intra-city cap (GH₵)", type: "number" },
];
const areaFields: FormField[] = [
  { key: "activeRegions", label: "Active regions", type: "text" },
  { key: "coverageRadiusKm", label: "Coverage radius (km)", type: "number" },
];
const promoFields: FormField[] = [
  { key: "promoTitle", label: "Promo title", type: "text" },
  { key: "promoSubtitle", label: "Promo subtitle", type: "text" },
  { key: "promoPercentLabel", label: "Promo badge (e.g. –100%)", type: "text" },
];
const teamFields: FormField[] = [
  { key: "fullName", label: "Full name", type: "text" },
  { key: "email", label: "Email", type: "text", inputType: "email" },
  { key: "password", label: "Temporary password", type: "text" },
];
const VEHICLE_LABELS: Record<VehicleTariff["vehicleType"], string> = {
  bike: "Bike",
  car: "Car",
  van: "Van",
  truck: "Truck",
};

function isPeakNow(peakHours: string): boolean {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Accra",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const nowMin = (hh === 24 ? 0 : hh) * 60 + mm;
  for (const w of (peakHours || "").split(",")) {
    const m = w.trim().match(/^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/);
    if (!m) continue;
    const s = Number(m[1]) * 60 + Number(m[2]);
    const e = Number(m[3]) * 60 + Number(m[4]);
    if (s <= e ? nowMin >= s && nowMin < e : nowMin >= s || nowMin < e) return true;
  }
  return false;
}

export const AdminSettingsPage: React.FC = () => {
  const { toast, confirm } = useUI();
  const { session } = useAuth();
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [tariffs, setTariffs] = useState<VehicleTariff[] | null>(null);
  const [team, setTeam] = useState<AdminTeamRow[] | null>(null);
  const [promoCodes, setPromoCodes] = useState<PromoCodeRule[]>([]);
  const [section, setSection] = useState<SectionKey>(null);
  const [editingTariff, setEditingTariff] = useState<VehicleTariff | null>(null);
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [saving, setSaving] = useState(false);

  // Live fare preview calculator state
  const [previewVehicle, setPreviewVehicle] = useState<VehicleTariff["vehicleType"]>("bike");
  const [previewKm, setPreviewKm] = useState<number>(6.2);

  const load = useCallback(async () => {
    try {
      const [nextSettings, nextTariffs, nextTeam, nextPromoCodes] = await Promise.all([
        api.getPlatformSettings(),
        api.fetchTariffs(),
        api.fetchAdminTeam(),
        api.fetchPromoCodes(),
      ]);
      setSettings(nextSettings);
      setTariffs(nextTariffs);
      setTeam(nextTeam);
      setPromoCodes(nextPromoCodes);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not load admin settings.");
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveSection = async (values: Record<string, any>) => {
    setSaving(true);
    try {
      const updated = await api.updatePlatformSettings(values);
      setSettings(updated);
      setSection(null);
      toast("Settings updated.");
    } catch (e: any) {
      toast(e?.message || "Failed to update settings.");
    } finally {
      setSaving(false);
    }
  };

  const saveTariff = async (values: Record<string, any>) => {
    if (!editingTariff) return;
    setSaving(true);
    try {
      const updated = await api.updateTariff(editingTariff.vehicleType, {
        baseFee: Number(values.baseFee),
        includedKm: Number(values.includedKm),
        perKmRate: Number(values.perKmRate),
        minFee: Number(values.minFee),
        maxFee: Number(values.maxFee),
      });
      setTariffs((prev) =>
        prev ? prev.map((t) => (t.vehicleType === updated.vehicleType ? updated : t)) : [updated]
      );
      setEditingTariff(null);
      toast(`${VEHICLE_LABELS[updated.vehicleType]} tariff updated.`);
    } catch (e: any) {
      toast(e?.message || "Failed to update tariff.");
    } finally {
      setSaving(false);
    }
  };

  const toggleSwitch = async (
    key: "pushEnabled" | "smsEnabled" | "maintenanceMode" | "surgeEnabled",
    value: boolean
  ) => {
    try {
      const updated = await api.updatePlatformSettings({ [key]: value });
      setSettings(updated);
      toast("Setting updated.");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update setting.");
    }
  };

  const inviteAdmin = async (values: Record<string, any>) => {
    setSaving(true);
    try {
      await api.inviteAdmin({ fullName: values.fullName, email: values.email, password: values.password });
      setTeam(await api.fetchAdminTeam());
      setAddingAdmin(false);
      toast("Admin invited.");
    } catch (e: any) {
      toast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const removeAdmin = async (row: AdminTeamRow) => {
    const ok = await confirm({
      title: "Remove admin",
      message: `Remove ${row.fullName} from the admin team?`,
      confirmLabel: "Remove",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.removeAdmin(row.id);
      setTeam(await api.fetchAdminTeam());
      toast("Admin removed from the team.");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not remove admin.");
    }
  };

  if (!settings || !tariffs || !team) {
    return (
      <div className="loading-center">
        <div className="spinner" />
      </div>
    );
  }

  const surgeActiveNow = settings.surgeEnabled && isPeakNow(settings.peakHours);
  const selectedTariff = tariffs.find((t) => t.vehicleType === previewVehicle) ?? tariffs[0];
  const billableKm = Math.max(0, Math.round((previewKm - selectedTariff.includedKm) * 100) / 100);
  const preSurge = selectedTariff.baseFee + billableKm * selectedTariff.perKmRate;
  const mult = surgeActiveNow ? settings.surgeMultiplier : 1;
  let deliveryFee = Math.max(selectedTariff.minFee, Math.round(preSurge * mult * 100) / 100);
  const capped = previewKm <= settings.capDistanceKm && deliveryFee > selectedTariff.maxFee;
  if (capped) deliveryFee = selectedTariff.maxFee;
  const previewTotal = Math.round((deliveryFee + settings.serviceFee) * 100) / 100;
  const previewRider = Math.round(((deliveryFee * settings.riderCommissionPercent) / 100) * 100) / 100;
  const previewPlatform = Math.round((previewTotal - previewRider) * 100) / 100;

  return (
    <div>
      <div className="admin-topbar">
        <div>
          <h2>Settings</h2>
          <div className="sub">Pricing, vehicle tariffs, surge, service areas &amp; platform configuration</div>
        </div>
      </div>

      <div className="admin-settings-body">
        <div className="card admin-profile-card">
          <div className="admin-profile-card-copy">
            <strong>My profile</strong>
            <span className="muted">Personalise your superadmin account.</span>
          </div>
          <ProfilePhotoEditor name={session?.user.fullName ?? ""} photoUrl={session?.user.profilePhotoUrl} />
        </div>

        <SettingsCard title="Global pricing & commission" onEdit={() => setSection("pricing")}>
          <Kv label="Service fee" value={formatCedis(settings.serviceFee)} />
          <Kv label="Rider commission" value={`${settings.riderCommissionPercent}% of delivery fee`} />
          <Kv label="Min rider withdrawal" value={formatCedis(settings.minWithdrawalAmount ?? 20)} />
          <Kv label="Withdrawal transfer fee" value={formatCedis(settings.withdrawalFee ?? 1)} />
          <Kv label="Intra-city cap distance" value={`${settings.capDistanceKm} km`} />
        </SettingsCard>

        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <p style={{ fontWeight: 600, fontSize: 13.5 }}>Vehicle tariffs (GH₵)</p>
            <span className="muted" style={{ fontSize: 11 }}>Base fee covers included km</span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--ink-soft)", borderBottom: "1px solid var(--line)" }}>
                  <th style={{ padding: "6px 4px" }}>Vehicle</th>
                  <th style={{ padding: "6px 4px" }}>Base</th>
                  <th style={{ padding: "6px 4px" }}>Incl. km</th>
                  <th style={{ padding: "6px 4px" }}>Per km</th>
                  <th style={{ padding: "6px 4px" }}>Min</th>
                  <th style={{ padding: "6px 4px" }}>Max cap</th>
                  <th style={{ padding: "6px 4px" }} />
                </tr>
              </thead>
              <tbody>
                {tariffs.map((t) => (
                  <tr key={t.vehicleType} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "8px 4px", fontWeight: 600 }}>{VEHICLE_LABELS[t.vehicleType]}</td>
                    <td style={{ padding: "8px 4px" }}>{formatCedis(t.baseFee)}</td>
                    <td style={{ padding: "8px 4px" }}>{t.includedKm} km</td>
                    <td style={{ padding: "8px 4px" }}>{formatCedis(t.perKmRate)}</td>
                    <td style={{ padding: "8px 4px" }}>{formatCedis(t.minFee)}</td>
                    <td style={{ padding: "8px 4px" }}>{formatCedis(t.maxFee)}</td>
                    <td style={{ padding: "8px 4px", textAlign: "right" }}>
                      <button
                        type="button"
                        className="link-text"
                        style={{ background: "none", border: "none", fontSize: 12 }}
                        onClick={() => setEditingTariff(t)}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <SettingsCard title="Peak-hour / rain surge" onEdit={() => setSection("surge")}>
          <SwitchRow
            label={surgeActiveNow ? "⚡ Surge is ACTIVE right now" : "Enable surge pricing"}
            value={settings.surgeEnabled}
            onChange={(v) => toggleSwitch("surgeEnabled", v)}
          />
          <Kv label="Surge multiplier" value={`${settings.surgeMultiplier}×`} />
          <Kv label="Peak windows (Accra)" value={settings.peakHours} />
        </SettingsCard>

        <div className="card" style={{ marginBottom: 14 }}>
          <p style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8 }}>Live fare preview calculator</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            <select
              id="preview-vehicle"
              name="previewVehicle"
              aria-label="Vehicle type for fare preview"
              value={previewVehicle}
              onChange={(e) => setPreviewVehicle(e.target.value as VehicleTariff["vehicleType"])}
              style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--line)", fontSize: 12.5 }}
            >
              {tariffs.map((t) => (
                <option key={t.vehicleType} value={t.vehicleType}>
                  {VEHICLE_LABELS[t.vehicleType]}
                </option>
              ))}
            </select>
            <input
              id="preview-distance"
              name="previewDistanceKm"
              aria-label="Distance in kilometers for fare preview"
              type="number"
              min={0.5}
              step={0.5}
              value={previewKm}
              onChange={(e) => setPreviewKm(Math.max(0.5, Number(e.target.value) || 0.5))}
              style={{ width: 90, padding: "6px 10px", borderRadius: 8, border: "1px solid var(--line)", fontSize: 12.5 }}
            />
            <span className="muted" style={{ fontSize: 12 }}>km</span>
            {capped && (
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--green-dark)", background: "var(--green-soft)", padding: "3px 8px", borderRadius: 999 }}>
                Cap applied
              </span>
            )}
            {surgeActiveNow && (
              <span style={{ fontSize: 11, fontWeight: 700, color: "#9A6B00", background: "#FFF6DE", padding: "3px 8px", borderRadius: 999 }}>
                ⚡ {settings.surgeMultiplier}× Surge
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 16, fontSize: 12.5, flexWrap: "wrap" }}>
            <div><span className="muted">Customer pays: </span><strong>{formatCedis(previewTotal)}</strong></div>
            <div><span className="muted">Rider gets: </span><strong>{formatCedis(previewRider)}</strong></div>
            <div><span className="muted">Platform keeps: </span><strong>{formatCedis(previewPlatform)}</strong></div>
          </div>
        </div>

        <SettingsCard title="Service areas" onEdit={() => setSection("areas")}>
          <Kv label="Active regions" value={settings.activeRegions} />
          <Kv label="Coverage radius" value={`${settings.coverageRadiusKm} km`} />
        </SettingsCard>

        <SettingsCard title="Home promo banner" onEdit={() => setSection("promo")}>
          <Kv label="Title" value={settings.promoTitle} />
          <Kv label="Subtitle" value={settings.promoSubtitle} />
          <Kv label="Badge" value={settings.promoPercentLabel} />
        </SettingsCard>

        <div style={{ marginBottom: 8 }}>
          <p style={{ fontWeight: 600, fontSize: 13.5 }}>Customer promo codes</p>
          <p className="muted" style={{ fontSize: 11, marginTop: 3 }}>
            Read-only local preview; persistent promo-code management is not available in the admin API.
          </p>
        </div>
        <div className="card" style={{ marginBottom: 14 }}>
          {promoCodes.length === 0 ? (
            <div className="muted" style={{ fontSize: 12.5 }}>No promo codes configured.</div>
          ) : (
            promoCodes.map((p) => {
              const expired = new Date(p.expiresAt).getTime() <= Date.now();
              return (
                <div key={p.code} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid var(--line)", gap: 10 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span className="tracking-code-badge">{p.code}</span>
                      <span style={{ fontWeight: 600, fontSize: 12.5 }}>
                        {p.discountType === "percent" ? `${p.discountValue}% off` : `${formatCedis(p.discountValue)} off`}
                      </span>
                      {expired && (
                        <span className="badge badge-red">Expired</span>
                      )}
                    </div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                      {p.description} · Max {p.maxUsesPerUser}/user · Expires {formatDate(p.expiresAt)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="card" style={{ marginBottom: 14 }}>
          <p style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>Notifications</p>
          <SwitchRow label="Push notifications" value={settings.pushEnabled} onChange={(v) => toggleSwitch("pushEnabled", v)} />
          <SwitchRow label="SMS alerts" value={settings.smsEnabled} onChange={(v) => toggleSwitch("smsEnabled", v)} />
        </div>

        <div className="card" style={{ marginBottom: 14 }}>
          <p style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>System</p>
          <SwitchRow label="Maintenance mode" value={settings.maintenanceMode} onChange={(v) => toggleSwitch("maintenanceMode", v)} />
          <Kv label="App version" value={settings.appVersion} />
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <p style={{ fontWeight: 600, fontSize: 13.5 }}>Admin team</p>
          <AddButton label="Invite admin" onClick={() => setAddingAdmin(true)} />
        </div>
        <div className="card" style={{ marginBottom: 24 }}>
          {team.map((a) => (
            <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 12.5 }}>{a.fullName}</div>
                <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{a.email}</div>
              </div>
              {team.length > 1 && <IconAction icon="delete" color="var(--danger)" title={`Remove ${a.fullName} from admin team`} onClick={() => removeAdmin(a)} />}
            </div>
          ))}
        </div>
      </div>

      <FormModal visible={section === "pricing"} title="Edit global pricing" fields={pricingFields} initialValues={settings} onClose={() => setSection(null)} onSubmit={saveSection} loading={saving} />
      <FormModal visible={section === "surge"} title="Edit peak-hour surge" fields={surgeFields} initialValues={settings} onClose={() => setSection(null)} onSubmit={saveSection} loading={saving} />
      <FormModal
        visible={Boolean(editingTariff)}
        title={editingTariff ? `Edit ${VEHICLE_LABELS[editingTariff.vehicleType]} tariff` : "Edit tariff"}
        fields={tariffFields}
        initialValues={editingTariff ?? {}}
        onClose={() => setEditingTariff(null)}
        onSubmit={saveTariff}
        loading={saving}
      />
      <FormModal visible={section === "areas"} title="Edit service areas" fields={areaFields} initialValues={settings} onClose={() => setSection(null)} onSubmit={saveSection} loading={saving} />
      <FormModal visible={section === "promo"} title="Edit promo banner" fields={promoFields} initialValues={settings} onClose={() => setSection(null)} onSubmit={saveSection} loading={saving} />
      <FormModal visible={addingAdmin} title="Invite admin" fields={teamFields} initialValues={{}} onClose={() => setAddingAdmin(false)} onSubmit={inviteAdmin} loading={saving} submitLabel="Send invite" />
    </div>
  );
};

const SettingsCard: React.FC<{ title: string; onEdit: () => void; children: React.ReactNode }> = ({ title, onEdit, children }) => (
  <div className="card" style={{ marginBottom: 14 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
      <p style={{ fontWeight: 600, fontSize: 13.5 }}>{title}</p>
      <button onClick={onEdit} className="link-text" style={{ background: "none", border: "none", fontSize: 12 }}>
        Edit
      </button>
    </div>
    {children}
  </div>
);

const Kv: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="kv-row">
    <span className="k">{label}</span>
    <span className="v">{value}</span>
  </div>
);

const SwitchRow: React.FC<{ label: string; value: boolean; onChange: (v: boolean) => void }> = ({ label, value, onChange }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0" }}>
    <span className="k" style={{ fontSize: 12.5 }}>{label}</span>
    <button className={`switch ${value ? "on" : ""}`} onClick={() => onChange(!value)}>
      <span className="knob" />
    </button>
  </div>
);
