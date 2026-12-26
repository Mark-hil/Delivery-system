import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import { RiderUser } from "@/types";
import { daysUntil, formatDate } from "@/utils/formatters";
import { POLICY_DOCUMENTS } from "@/services/policy";
import { PolicyModal } from "@/components/PolicyModal";
import { ProfilePhotoEditor } from "@/components/ProfilePhoto";
import { Icon } from "@/components/Icon";

const RIDER_PREFS_KEY = "swiftsend_rider_prefs_v1";

interface RiderPrefs {
  jobSoundAlerts: boolean;
  autoAcceptPrompt: boolean;
}

function loadRiderPrefs(): RiderPrefs {
  try {
    const raw = localStorage.getItem(RIDER_PREFS_KEY);
    if (raw) return JSON.parse(raw) as RiderPrefs;
  } catch {
    // ignore
  }
  return { jobSoundAlerts: true, autoAcceptPrompt: true };
}

export const RiderProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { session, signOut, deleteAccount } = useAuth();
  const { toast, confirm } = useUI();
  const rider = session?.user as RiderUser;
  const [policyModal, setPolicyModal] = useState<"rider" | "privacy" | null>(null);
<<<<<<< HEAD
  const [ratingsOpen, setRatingsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prefs, setPrefs] = useState<RiderPrefs>(loadRiderPrefs);

  const togglePref = (key: keyof RiderPrefs) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(RIDER_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    toast("Rider preference updated.");
  };
=======
  const [deletingAccount, setDeletingAccount] = useState(false);
>>>>>>> 804c956 (feat: integrate native push notifications and account deletion functionality)

  const handleLogout = async () => {
    const ok = await confirm({ title: "Log out", confirmLabel: "Log out", destructive: true });
    if (ok) await signOut();
  };

<<<<<<< HEAD
  const validDocsCount =
    rider?.documents.filter(
      (d) => d.required && d.uri && (!d.expiresAt || daysUntil(d.expiresAt) > 0)
    ).length ?? 0;
  const requiredDocsCount = rider?.documents.filter((d) => d.required).length ?? 0;
=======
  const handleDeleteAccount = async () => {
    const ok = await confirm({
      title: "Delete rider account",
      message:
        "This permanently closes your rider account and deletes uploaded KYC documents and payout details. Complete active deliveries and wait for pending payouts first.",
      confirmLabel: "Delete permanently",
      destructive: true,
    });
    if (!ok) return;

    setDeletingAccount(true);
    try {
      const msg = await deleteAccount();
      toast(msg);
      navigate("/login", { replace: true });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setDeletingAccount(false);
    }
  };
>>>>>>> 804c956 (feat: integrate native push notifications and account deletion functionality)

  return (
    <div className="laptop-two-col" style={{ padding: 0 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="laptop-card" style={{ textAlign: "center", padding: "24px 22px" }}>
          <ProfilePhotoEditor
            name={rider?.fullName ?? ""}
            photoUrl={rider?.profilePhotoUrl}
            subtitle="Upload a clear portrait photo so customers can identify you at pickup."
          />
          <div
            className="muted"
            style={{ fontSize: 12.5, marginTop: 10, display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Icon name="rating" size={14} color="var(--yellow)" />
            <span>{rider?.rating || "New"} · {rider?.trips ?? 0} trips</span>
          </div>
        </div>

        <div className="laptop-card flush-x">
          <button type="button" className="menu-row" onClick={() => setRatingsOpen(true)}>
            <div className="icon-wrap"><Icon name="rating" size={17} color="var(--ink-soft)" /></div>
            <span className="label">Ratings &amp; Performance</span>
            <span className="muted">›</span>
          </button>
          <button type="button" className="menu-row" onClick={() => setSettingsOpen(true)}>
            <div className="icon-wrap"><Icon name="settings" size={17} color="var(--ink-soft)" /></div>
            <span className="label">Dispatch Preferences</span>
            <span className="muted">›</span>
          </button>
          <button type="button" className="menu-row" onClick={() => setPolicyModal("rider")}>
            <div className="icon-wrap"><Icon name="policy" size={17} color="var(--ink-soft)" /></div>
            <span className="label">Rider Policy</span>
            <span className="muted">›</span>
          </button>
          <button type="button" className="menu-row" onClick={() => setPolicyModal("privacy")}>
            <div className="icon-wrap"><Icon name="security" size={17} color="var(--ink-soft)" /></div>
            <span className="label">Privacy Policy</span>
            <span className="muted">›</span>
          </button>
<<<<<<< HEAD
          <button type="button" className="menu-row" style={{ borderBottom: "none" }} onClick={handleLogout}>
            <div className="icon-wrap"><Icon name="logout" size={17} color="var(--danger)" /></div>
=======
          <button className="menu-row" onClick={handleLogout}>
            <div className="icon-wrap">↪</div>
>>>>>>> 804c956 (feat: integrate native push notifications and account deletion functionality)
            <span className="label" style={{ color: "var(--danger)" }}>Logout</span>
          </button>
          <button
            className="menu-row"
            style={{ borderBottom: "none" }}
            disabled={deletingAccount}
            onClick={handleDeleteAccount}
          >
            <div className="icon-wrap">🗑</div>
            <span className="label" style={{ color: "var(--danger)" }}>
              {deletingAccount ? "Deleting account…" : "Delete Account"}
            </span>
          </button>
        </div>
      </div>

      <div className="rider-profile-section" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <p className="section-label" style={{ margin: "6px 22px 8px", fontWeight: 600, fontSize: 13 }}>Safety &amp; trust</p>
          <div className="card" style={{ margin: "0 22px" }}>
            <div className="kv-row">
              <span className="k">Face verification</span>
              <span className="v" style={{ color: rider?.facePhotoUri ? "var(--green-dark)" : "var(--danger)" }}>
                {rider?.facePhotoUri ? "Verified" : "Not captured"}
              </span>
            </div>
            {["idFront", "idBack", "drivingLicense", "insurance"].map((kind) => {
              const document = rider?.documents.find((item) => item.kind === kind);
              const expired = document?.expiresAt ? daysUntil(document.expiresAt) <= 0 : false;
              return (
                <div className="kv-row" key={kind}>
                  <span className="k">{document?.label ?? kind}</span>
                  <span className="v" style={{ color: document?.uri && !expired ? "var(--green-dark)" : "var(--danger)" }}>
                    {document?.uri ? (expired ? "Expired" : "Submitted / valid") : "Missing"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <p className="section-label" style={{ margin: "6px 22px 8px", fontWeight: 600, fontSize: 13 }}>Vehicle</p>
          <div className="card" style={{ margin: "0 22px" }}>
            <div className="kv-row">
              <span className="k">Type</span>
              <span className="v" style={{ textTransform: "capitalize" }}>{rider?.vehicleType}</span>
            </div>
            <div className="kv-row">
              <span className="k">Plate number</span>
              <span className="v">{rider?.plateNumber}</span>
            </div>
          </div>
        </div>

        <div>
          <p className="section-label" style={{ margin: "6px 22px 8px", fontWeight: 600, fontSize: 13 }}>Documents</p>
          <div className="card" style={{ margin: "0 22px" }}>
            {rider?.documents.map((d) => {
              const expired = d.expiresAt ? daysUntil(d.expiresAt) <= 0 : false;
              const soon = d.expiresAt ? daysUntil(d.expiresAt) > 0 && daysUntil(d.expiresAt) <= 14 : false;
              return (
                <div key={d.kind} className="kv-row">
                  <span className="k">{d.label}</span>
                  <span className="v" style={{ color: expired ? "var(--danger)" : soon ? "var(--warning)" : "var(--ink)" }}>
                    {d.expiresAt ? `Until ${formatDate(d.expiresAt)}` : d.uri ? "Uploaded" : "Not uploaded"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {ratingsOpen && (
        <div className="modal-backdrop" onClick={() => setRatingsOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Ratings &amp; Performance</h3>
              <button type="button" onClick={() => setRatingsOpen(false)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="kv-row">
              <span className="k">Customer Rating</span>
              <span className="v" style={{ color: "var(--green-dark)" }}>
                {rider?.rating ? `${rider.rating.toFixed(1)} / 5.0` : "New Rider"}
              </span>
            </div>
            <div className="kv-row">
              <span className="k">Completed Trips</span>
              <span className="v">{rider?.trips ?? 0}</span>
            </div>
            <div className="kv-row">
              <span className="k">Vehicle &amp; Plate</span>
              <span className="v" style={{ textTransform: "capitalize" }}>
                {rider?.vehicleType} · {rider?.plateNumber}
              </span>
            </div>
            <div className="kv-row" style={{ borderBottom: "none" }}>
              <span className="k">Compliance Documents</span>
              <span className="v">{validDocsCount} / {requiredDocsCount} valid</span>
            </div>
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Dispatch Preferences</h3>
              <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="kv-row" style={{ alignItems: "center", padding: "10px 0" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Incoming Job Sound Alerts</div>
                <div className="muted" style={{ fontSize: 11.5 }}>Alert immediately when nearby requests arrive</div>
              </div>
              <button
                type="button"
                className={`switch ${prefs.jobSoundAlerts ? "on" : ""}`}
                onClick={() => togglePref("jobSoundAlerts")}
              >
                <span className="knob" />
              </button>
            </div>
            <div className="kv-row" style={{ alignItems: "center", padding: "10px 0", borderBottom: "none" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Show Navigation Prompt on Pickup</div>
                <div className="muted" style={{ fontSize: 11.5 }}>Prompt turn-by-turn map route after accepting</div>
              </div>
              <button
                type="button"
                className={`switch ${prefs.autoAcceptPrompt ? "on" : ""}`}
                onClick={() => togglePref("autoAcceptPrompt")}
              >
                <span className="knob" />
              </button>
            </div>
          </div>
        </div>
      )}

      <PolicyModal document={policyModal ? POLICY_DOCUMENTS[policyModal] : null} onClose={() => setPolicyModal(null)} />
    </div>
  );
};
