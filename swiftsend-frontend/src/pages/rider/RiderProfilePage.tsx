import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import { RiderUser } from "@/types";
import { daysUntil, formatDate } from "@/utils/formatters";
import { POLICY_DOCUMENTS } from "@/services/policy";
import { PolicyModal } from "@/components/PolicyModal";

export const RiderProfilePage: React.FC = () => {
  const { session, signOut } = useAuth();
  const { toast, confirm } = useUI();
  const rider = session?.user as RiderUser;
  const [policyModal, setPolicyModal] = useState<"rider" | "privacy" | null>(null);

  const handleLogout = async () => {
    const ok = await confirm({ title: "Log out", confirmLabel: "Log out", destructive: true });
    if (ok) await signOut();
  };

  return (
    <div className="laptop-two-col" style={{ padding: 0 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="laptop-card" style={{ textAlign: "center", padding: "24px 22px" }}>
          {rider?.facePhotoUri && !rider.facePhotoUri.startsWith("mock://") ? (
            <img
              src={rider.facePhotoUri}
              alt={rider.fullName}
              style={{ width: 82, height: 82, borderRadius: 41, objectFit: "cover", margin: "0 auto 12px" }}
            />
          ) : (
            <div style={{ width: 82, height: 82, borderRadius: 41, background: "var(--yellow)", margin: "0 auto 12px" }} />
          )}
          <div style={{ fontWeight: 700, fontSize: 17 }}>{rider?.fullName}</div>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
            ⭐ {rider?.rating || "New"} · {rider?.trips} trips
          </div>
        </div>

        <div className="laptop-card flush-x">
          <button className="menu-row" onClick={() => toast("Ratings isn't wired up in this demo build.")}>
            <div className="icon-wrap">⭐</div>
            <span className="label">Ratings</span>
          </button>
          <button className="menu-row" onClick={() => toast("Settings isn't wired up in this demo build.")}>
            <div className="icon-wrap">⚙️</div>
            <span className="label">Settings</span>
          </button>
          <button className="menu-row" onClick={() => setPolicyModal("rider")}>
            <div className="icon-wrap">📜</div>
            <span className="label">Rider Policy</span>
          </button>
          <button className="menu-row" onClick={() => setPolicyModal("privacy")}>
            <div className="icon-wrap">🔒</div>
            <span className="label">Privacy Policy</span>
          </button>
          <button className="menu-row" style={{ borderBottom: "none" }} onClick={handleLogout}>
            <div className="icon-wrap">↪</div>
            <span className="label" style={{ color: "var(--danger)" }}>Logout</span>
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
                {rider?.facePhotoUri ? "Captured ✓" : "Not captured"}
              </span>
            </div>
            {["idFront", "idBack", "drivingLicense", "insurance"].map((kind) => {
              const document = rider?.documents.find((item) => item.kind === kind);
              const expired = document?.expiresAt ? daysUntil(document.expiresAt) <= 0 : false;
              return (
                <div className="kv-row" key={kind}>
                  <span className="k">{document?.label ?? kind}</span>
                  <span className="v" style={{ color: document?.uri && !expired ? "var(--green-dark)" : "var(--danger)" }}>
                    {document?.uri ? expired ? "Expired" : "Submitted / valid" : "Missing"}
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
          <PolicyModal document={policyModal ? POLICY_DOCUMENTS[policyModal] : null} onClose={() => setPolicyModal(null)} />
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
    </div>
  );
};
