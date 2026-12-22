import React from "react";
import { NavLink, Outlet } from "react-router-dom";
import { Icon, IconName } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { useRiderJob } from "@/context/RiderJobContext";
import { useUI } from "@/context/UIContext";
import { RiderUser } from "@/types";
import { RiderSosButton } from "@/components/RiderSosButton";

const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: "/rider/dashboard", label: "Home", icon: "home" },
  { to: "/rider/earnings", label: "Earnings", icon: "earnings" },
  { to: "/rider/profile", label: "Profile", icon: "profile" },
];

export const RiderLayout: React.FC = () => {
  const { session, signOut } = useAuth();
  const { isOnline, toggleOnline } = useRiderJob();
  const { confirm } = useUI();
  const rider = session?.user as RiderUser | undefined;

  const handleLogout = async () => {
    const ok = await confirm({
      title: "Log out",
      message: "Are you sure you want to log out?",
      confirmLabel: "Log out",
      destructive: true,
    });
    if (ok) await signOut();
  };

  return (
    <div className="page app-workspace">
      <header className="top-shell-nav">
        <div className="app-header">
          <div className="app-header-brand">
            <img className="mark" src="/logo-mark.png" alt="SwiftSend" />
            <span className="name">SwiftSend</span>
          </div>
          <span
            className="mobile-header-pill"
            style={{
              background: isOnline ? "var(--green-soft)" : "var(--bg)",
              color: isOnline ? "var(--green-dark)" : "var(--ink-soft)",
              border: "1px solid var(--line)",
            }}
          >
            {isOnline ? "● Online" : "○ Offline"}
          </span>
        </div>

        <nav className="bottom-nav">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} className={({ isActive }) => `item ${isActive ? "active" : ""}`}>
              <Icon name={t.icon} />
              {t.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            onClick={toggleOnline}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "10px 12px",
              borderRadius: 12,
              border: "none",
              background: isOnline ? "var(--green-soft)" : "var(--bg)",
              color: isOnline ? "var(--green-dark)" : "var(--ink-soft)",
              fontWeight: 700,
              fontSize: 12.5,
              width: "100%",
            }}
          >
            <span>{isOnline ? "● Online" : "○ Offline"}</span>
            <span className={`switch ${isOnline ? "on" : ""}`}>
              <span className="knob" />
            </span>
          </button>

          <div className="sidebar-user-card">
            <div className="sidebar-user-avatar" style={{ background: "var(--ink)" }}>
              {rider?.fullName?.slice(0, 2).toUpperCase() ?? "RD"}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 12.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {rider?.fullName ?? "Rider"}
              </div>
              <div className="muted" style={{ fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {rider?.plateNumber ?? "Active rider"}
              </div>
            </div>
          </div>

          <button type="button" className="sidebar-logout-btn" onClick={handleLogout}>
            <span>↪</span>
            Log out
          </button>
        </div>
      </header>

      <div className="page-scroll">
        <Outlet />
      </div>
      <RiderSosButton />
    </div>
  );
};
