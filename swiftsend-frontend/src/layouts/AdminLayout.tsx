import React, { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { AdminNotificationItem } from "@/services/mockApi";
import { showLocalNotification } from "@/services/notifications";
import { loadReadNotifIds, saveReadNotifIds } from "@/pages/admin/AdminNotificationsPage";
import { formatDateTime } from "@/utils/formatters";
import { Icon, IconName } from "@/components/Icon";
import { ProfileAvatar } from "@/components/ProfilePhoto";

const modules: { to: string; label: string; icon: IconName }[] = [
  { to: "/admin/dashboard", label: "Dashboard", icon: "dashboard" },
  { to: "/admin/notifications", label: "Notifications", icon: "notifications" },
  { to: "/admin/users", label: "Users", icon: "users" },
  { to: "/admin/riders", label: "Riders", icon: "rider" },
  { to: "/admin/deliveries", label: "Deliveries", icon: "deliveries" },
  { to: "/admin/payments", label: "Payments", icon: "payments" },
  { to: "/admin/reports", label: "Reports", icon: "reports" },
  { to: "/admin/settings", label: "Settings", icon: "settings" },
];

export const AdminLayout: React.FC = () => {
  const navigate = useNavigate();
  const { session, signOut } = useAuth();
  const { confirm, toast } = useUI();

  const [notifs, setNotifs] = useState<AdminNotificationItem[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => loadReadNotifIds());
  const [bellOpen, setBellOpen] = useState(false);
  const seenSessionIdsRef = useRef<Set<string> | null>(null);

  const pollNotifications = useCallback(async () => {
    try {
      const list = await api.fetchAdminNotifications();
      const currentRead = loadReadNotifIds();
      setNotifs(list);
      setReadIds(currentRead);

      if (seenSessionIdsRef.current === null) {
        seenSessionIdsRef.current = new Set(list.map((n) => n.id));
      } else {
        const newlyArrived = list.filter(
          (n) => !seenSessionIdsRef.current!.has(n.id) && !currentRead.has(n.id)
        );
        newlyArrived.forEach((n) => seenSessionIdsRef.current!.add(n.id));
        if (newlyArrived.length > 0) {
          const first = newlyArrived[0];
          toast(first.title);
          showLocalNotification(first.title, first.message);
        }
      }
    } catch {
      // ignore transient polling error
    }
  }, [toast]);

  useEffect(() => {
    pollNotifications();
    const timer = setInterval(pollNotifications, 12000);
    const onUpdated = () => setReadIds(loadReadNotifIds());
    window.addEventListener("swiftsend:admin-notifs-updated", onUpdated);
    return () => {
      clearInterval(timer);
      window.removeEventListener("swiftsend:admin-notifs-updated", onUpdated);
    };
  }, [pollNotifications]);

  const unreadNotifs = notifs.filter((n) => !readIds.has(n.id));
  const unreadCount = unreadNotifs.length;

  const markAllRead = () => {
    const next = new Set(readIds);
    notifs.forEach((n) => next.add(n.id));
    setReadIds(next);
    saveReadNotifIds(next);
  };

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
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="brand">
          <img src="/logo-mark.png" alt="SwiftSend" style={{ width: 30, height: 30, objectFit: "contain" }} />
          <div>
            <div className="name">SwiftSend</div>
            <div className="sub">{session?.user.fullName ?? "Admin"}</div>
          </div>
        </div>

        {modules.map((m) => (
          <NavLink key={m.to} to={m.to} className={({ isActive }) => `admin-nav-item ${isActive ? "active" : ""}`}>
            <Icon name={m.icon} size={18} />
            <span style={{ flex: 1 }}>{m.label}</span>
            {m.to === "/admin/notifications" && unreadCount > 0 && (
              <span className="admin-nav-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
            )}
          </NavLink>
        ))}

        <div style={{ flex: 1 }} />
        <button
          type="button"
          className="admin-sidebar-profile"
          onClick={() => navigate("/admin/settings")}
          title="Update your Superadmin profile photo"
        >
          <ProfileAvatar
            name={session?.user.fullName ?? "Admin"}
            photoUrl={session?.user.profilePhotoUrl}
            size={34}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 12.5, color: "#ffffff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {session?.user.fullName ?? "Superadmin"}
            </div>
            <div style={{ fontSize: 10.5, color: "#94a3b8" }}>Profile &amp; photo</div>
          </div>
        </button>
        <button type="button" className="admin-nav-item" onClick={handleLogout} style={{ color: "#f08a93" }}>
          <Icon name="logout" size={18} />
          Log out
        </button>
      </aside>

      <main className="admin-main">
        <div className="admin-notif-bar">
          <div className="muted" style={{ fontSize: 12 }}>
            Live activity feed: Customers &amp; Riders
          </div>
          <div style={{ position: "relative" }}>
              <button
                type="button"
                className="admin-profile-trigger"
                onClick={() => navigate("/admin/settings")}
                aria-label="Open your profile settings"
                title="Profile settings"
              >
                <ProfileAvatar
                  name={session?.user.fullName ?? ""}
                  photoUrl={session?.user.profilePhotoUrl}
                  size={34}
                />
                <span>{session?.user.fullName ?? "Admin"}</span>
              </button>
            <button
              type="button"
              className="admin-bell-btn"
              onClick={() => setBellOpen((v) => !v)}
            >
              <Icon name="notifications" size={16} />
              <span>Alerts</span>
              {unreadCount > 0 && <span className="admin-bell-count">{unreadCount}</span>}
            </button>

            {bellOpen && (
              <div className="admin-bell-popover">
                <div className="admin-bell-popover-head">
                  <strong>Notifications ({unreadCount} unread)</strong>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="link-text"
                      style={{ background: "none", border: "none", fontSize: 11.5 }}
                      onClick={markAllRead}
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="admin-bell-popover-list">
                  {notifs.slice(0, 6).map((n) => {
                    const isRead = readIds.has(n.id);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        className={`admin-bell-item ${isRead ? "" : "unread"}`}
                        onClick={() => {
                          const next = new Set(readIds);
                          next.add(n.id);
                          setReadIds(next);
                          saveReadNotifIds(next);
                          setBellOpen(false);
                          navigate(n.linkTo);
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <span style={{ fontWeight: 700, fontSize: 12 }}>
                            <Icon name={n.source === "customer" ? "users" : "rider"} size={15} /> {n.title}
                          </span>
                        </div>
                        <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{n.message}</div>
                        <div className="muted" style={{ fontSize: 10, marginTop: 3 }}>{formatDateTime(n.createdAt)}</div>
                      </button>
                    );
                  })}
                  {notifs.length === 0 && (
                    <div className="muted text-center" style={{ padding: 16, fontSize: 12 }}>
                      No notifications yet.
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="admin-bell-popover-foot"
                  onClick={() => {
                    setBellOpen(false);
                    navigate("/admin/notifications");
                  }}
                >
                  Open full notifications center →
                </button>
              </div>
            )}
          </div>
        </div>

        <Outlet />
      </main>
    </div>
  );
};
