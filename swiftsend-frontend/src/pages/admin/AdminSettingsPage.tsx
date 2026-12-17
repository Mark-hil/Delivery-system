import React, { useEffect, useState } from "react";
import { IconAction, AddButton } from "@/components/AdminWidgets";
import { FormModal, FormField } from "@/components/FormModal";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { PlatformSettings, AdminTeamRow, VehicleTariff, PromoCodeRule } from "@/services/mockApi";
import { formatCedis, formatDate } from "@/utils/formatters";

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
const promoCodeFields: FormField[] = [
  { key: "code", label: "Promo code (e.g. SWIFT25)", type: "text" },
  { key: "description", label: "Description", type: "text" },
  { key: "discountType", label: "Discount type", type: "select", options: ["percent", "fixed"] },
  { key: "discountValue", label: "Discount value (% or GH₵)", type: "number" },
  { key: "minOrderAmount", label: "Minimum order amount (GH₵)", type: "number" },
  { key: "maxUsesPerUser", label: "Max uses per customer", type: "number" },
  { key: "validDays", label: "Valid for (days from today)", type: "number" },
];

const VEHICLE_LABELS: Record<VehicleTariff["vehicleType"], string> = {
  bike: "🏍 Bike",
  car: "🚗 Car",
  van: "🚐 Van",
  truck: "🚛 Truck",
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
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [tariffs, setTariffs] = useState<VehicleTariff[] | null>(null);
  const [team, setTeam] = useState<AdminTeamRow[] | null>(null);
  const [promoCodes, setPromoCodes] = useState<PromoCodeRule[]>([]);
  const [section, setSection] = useState<SectionKey>(null);
  const [editingTariff, setEditingTariff] = useState<VehicleTariff | null>(null);
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [addingPromo, setAddingPromo] = useState(false);
  const [saving, setSaving] = useState(false);

  // Live fare preview calculator state
  const [previewVehicle, setPreviewVehicle] = useState<VehicleTariff["vehicleType"]>("bike");
  const [previewKm, setPreviewKm] = useState<number>(6.2);

  const load = () => {
    api.getPlatformSettings().then(setSettings);
    api.fetchTariffs().then(setTariffs);
    api.fetchAdminTeam().then(setTeam);
    api.fetchPromoCodes().then(setPromoCodes);
  };
  useEffect(load, []);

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
    const updated = await api.updatePlatformSettings({ [key]: value });
    setSettings(updated);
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
    await api.removeAdmin(row.id);
    setTeam(await api.fetchAdminTeam());
  };

  const addPromoCode = async (values: Record<string, any>) => {
    const code = String(values.code ?? "").trim().toUpperCase();
    if (!code) {
      toast("Please enter a promo code.");
      return;
    }
    setSaving(true);
    try {
      const days = Math.max(1, Number(values.validDays) || 30);
      const updated = await api.createPromoCode({
        code,
        description: values.description?.trim() || "Promotional discount",
        discountType: values.discountType === "fixed" ? "fixed" : "percent",
        discountValue: Math.max(1, Number(values.discountValue) || 10),
        minOrderAmount: Math.max(0, Number(values.minOrderAmount) || 0),
        maxUsesPerUser: Math.max(1, Number(values.maxUsesPerUser) || 1),
        expiresAt: new Date(Date.now() + days * 86400000).toISOString(),
        active: true,
      });
      setPromoCodes(updated);
      setAddingPromo(false);
      toast(`Promo code ${code} added.`);
    } finally {
      setSaving(false);
    }
  };

  const removePromoCode = async (code: string) => {
    const ok = await confirm({
      title: "Delete promo code",
      message: `Remove promo code ${code}?`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    setPromoCodes(await api.deletePromoCode(code));
    toast(`Promo code ${code} removed.`);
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

      <div style={{ padding: "0 28px" }}>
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
          <div style={{ display: "flex", gap: 16, fontSize: 12.5 }}>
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

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <p style={{ fontWeight: 600, fontSize: 13.5 }}>Customer promo codes</p>
          <AddButton label="New promo code" onClick={() => setAddingPromo(true)} />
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
                  <IconAction icon="🗑" color="var(--danger)" title="Delete promo code" onClick={() => removePromoCode(p.code)} />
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
              {team.length > 1 && <IconAction icon="🗑" color="var(--danger)" title="Remove" onClick={() => removeAdmin(a)} />}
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
      <FormModal
        visible={addingPromo}
        title="Create promo code"
        fields={promoCodeFields}
        initialValues={{ discountType: "percent", discountValue: 15, minOrderAmount: 10, maxUsesPerUser: 1, validDays: 30 }}
        onClose={() => setAddingPromo(false)}
        onSubmit={addPromoCode}
        loading={saving}
        submitLabel="Create code"
      />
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
