import React, { useState } from "react";
import { Icon } from "@/components/Icon";

interface MaintenanceScreenProps {
  roleLabel: "Customer" | "Rider";
  onRetry: () => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
}

export const MaintenanceScreen: React.FC<MaintenanceScreenProps> = ({
  roleLabel,
  onRetry,
  onSignOut,
}) => {
  const [checking, setChecking] = useState(false);

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onRetry();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="maintenance-shell">
      <div className="maintenance-card">
        <div className="maintenance-brand">
          <img src="/logo.png" alt="SwiftSend" style={{ width: 132, height: "auto", objectFit: "contain" }} />
        </div>

        <div className="maintenance-icon">
          <Icon name="settings" size={32} color="var(--warning)" />
        </div>
        <span className="badge badge-orange" style={{ marginBottom: 12 }}>
          Maintenance Mode Active · {roleLabel} App Paused
        </span>

        <h2 style={{ fontSize: 22, marginBottom: 10 }}>We&apos;ll be back shortly</h2>
        <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.6, marginBottom: 22 }}>
          SwiftSend is currently undergoing scheduled system maintenance. All{" "}
          {roleLabel === "Customer" ? "bookings, tracking, and payments" : "job dispatches, pickups, and payouts"}{" "}
          are temporarily disabled until maintenance is complete.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={checking}
            onClick={handleCheck}
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            <Icon name="refresh" size={16} color="#ffffff" />
            {checking ? "Checking status…" : "Check Availability"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onSignOut()}
          >
            Log out
          </button>
        </div>
      </div>
    </div>
  );
};
