import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Icon, IconName } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import { CustomerUser } from "@/types";
import { ProfileAvatar } from "@/components/ProfilePhoto";

const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: "/customer/home", label: "Home", icon: "home" },
  { to: "/customer/orders", label: "My Deliveries", icon: "orders" },
  { to: "/customer/reports", label: "Reports", icon: "reports" },
  { to: "/customer/profile", label: "Profile", icon: "profile" },
];

export const CustomerLayout: React.FC = () => {
  const navigate = useNavigate();
  const { session, signOut } = useAuth();
  const { confirm } = useUI();
  const customer = session?.user as CustomerUser | undefined;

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
          <button
            type="button"
            className="mobile-header-pill customer-header-profile"
            onClick={() => navigate("/customer/profile")}
            aria-label="Open customer profile"
          >
            <ProfileAvatar
              name={customer?.fullName ?? ""}
              photoUrl={customer?.profilePhotoUrl}
              size={24}
            />
            <span>{customer?.fullName?.split(" ")[0] || "Profile"}</span>
          </button>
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
            className="btn btn-primary"
            style={{ padding: "11px 14px", fontSize: 13 }}
            onClick={() => navigate("/customer/request")}
          >
            + New delivery
          </button>
          <div className="sidebar-user-card">
            <ProfileAvatar name={customer?.fullName ?? ""} photoUrl={customer?.profilePhotoUrl} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 12.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {customer?.fullName ?? "Customer"}
              </div>
              <div className="muted" style={{ fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {customer?.phone ?? ""}
              </div>
            </div>
          </div>
          <button type="button" className="sidebar-logout-btn" onClick={handleLogout}>
            <Icon name="logout" size={16} />
            Log out
          </button>
        </div>
      </header>

      <div className="page-scroll">
        <Outlet />
      </div>
    </div>
  );
};
