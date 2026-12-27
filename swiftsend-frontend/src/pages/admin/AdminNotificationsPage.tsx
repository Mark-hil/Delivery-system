import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StatusBadge, BadgeTone } from "@/components/Primitives";
import * as api from "@/services/mockApi";
import { AdminNotificationItem } from "@/services/mockApi";
import { formatDateTime } from "@/utils/formatters";
import { Icon } from "@/components/Icon";

export const ADMIN_READ_NOTIFS_KEY = "swiftsend_admin_read_notifs_v1";

export function loadReadNotifIds(): Set<string> {
  try {
    const raw = localStorage.getItem(ADMIN_READ_NOTIFS_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    // ignore
  }
  return new Set();
}

export function saveReadNotifIds(ids: Set<string>) {
  try {
    localStorage.setItem(ADMIN_READ_NOTIFS_KEY, JSON.stringify([...ids]));
    window.dispatchEvent(new Event("swiftsend:admin-notifs-updated"));
  } catch {
    // ignore
  }
}

const severityTone: Record<AdminNotificationItem["severity"], BadgeTone> = {
  urgent: "red",
  warning: "orange",
  info: "blue",
  success: "green",
};

export const AdminNotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState<AdminNotificationItem[] | null>(null);
  const [readIds, setReadIds] = useState<Set<string>>(() => loadReadNotifIds());
  const [sourceFilter, setSourceFilter] = useState<"all" | "customer" | "rider">("all");
  const [readFilter, setReadFilter] = useState<"all" | "unread">("all");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const list = await api.fetchAdminNotifications();
      setItems(list);
      setReadIds(loadReadNotifIds());
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const markAsRead = (id: string) => {
    const next = new Set(readIds);
    next.add(id);
    setReadIds(next);
    saveReadNotifIds(next);
  };

  const markAllRead = () => {
    if (!items) return;
    const next = new Set(readIds);
    items.forEach((i) => next.add(i.id));
    setReadIds(next);
    saveReadNotifIds(next);
  };

  const openNotification = (id: string, linkTo: string) => {
    markAsRead(id);
    navigate(linkTo);
  };

  const filtered = useMemo(() => {
    if (!items) return [];
    const q = search.trim().toLowerCase();
    return items.filter((n) => {
      if (sourceFilter !== "all" && n.source !== sourceFilter) return false;
      if (readFilter === "unread" && readIds.has(n.id)) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q)
      );
    });
  }, [items, sourceFilter, readFilter, readIds, search]);

  if (!items) {
    return (
      <div className="loading-center">
        <div className="spinner" />
        Loading notifications…
      </div>
    );
  }

  const unreadCount = items.filter((n) => !readIds.has(n.id)).length;
  const customerCount = items.filter((n) => n.source === "customer").length;
  const riderCount = items.filter((n) => n.source === "rider").length;

  return (
    <div className="admin-page">
      <div className="admin-topbar">
        <div>
          <h2>Notifications</h2>
          <div className="sub">
            {unreadCount} unread · {customerCount} from customers · {riderCount} from riders
          </div>
        </div>
        <div className="admin-topbar-actions">
          <input
            id="admin-notifications-search"
            name="adminNotificationsSearch"
            type="search"
            className="admin-search"
            placeholder="Search customer, rider, tracking #…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="filter-chip" onClick={load} disabled={refreshing} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icon name="refresh" size={13} />
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          {unreadCount > 0 && (
            <button type="button" className="add-btn" onClick={markAllRead}>
              <Icon name="approve" size={14} color="#ffffff" /> Mark all read
            </button>
          )}
        </div>
      </div>

      <div className="filter-row">
        {(
          [
            { key: "all", label: `All (${items.length})` },
            { key: "customer", label: `Customers (${customerCount})` },
            { key: "rider", label: `Riders (${riderCount})` },
          ] as const
        ).map((f) => (
          <button
            key={f.key}
            type="button"
            className={`filter-chip ${sourceFilter === f.key ? "selected" : ""}`}
            onClick={() => setSourceFilter(f.key)}
          >
            {f.label}
          </button>
        ))}

        <button
          type="button"
          className={`filter-chip ${readFilter === "unread" ? "selected" : ""}`}
          onClick={() => setReadFilter((prev) => (prev === "all" ? "unread" : "all"))}
        >
          Unread only ({unreadCount})
        </button>
      </div>

      <div className="admin-notif-list">
        {filtered.length === 0 ? (
          <div className="panel" style={{ textAlign: "center", padding: 32 }}>
            <div className="muted" style={{ fontSize: 13 }}>No notifications match this filter.</div>
          </div>
        ) : (
          filtered.map((n) => {
            const isRead = readIds.has(n.id);
            return (
              <div
                key={n.id}
                className={`admin-notif-card ${isRead ? "read" : "unread"}`}
                role="button"
                tabIndex={0}
                onClick={() => openNotification(n.id, n.linkTo)}
                onKeyDown={(event) => {
                  if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault();
                    openNotification(n.id, n.linkTo);
                  }
                }}
              >
                <div className="admin-notif-icon">
                  <Icon name={n.source === "customer" ? "users" : "rider"} size={18} />
                </div>
                <div className="admin-notif-body">
                  <div className="admin-notif-top">
                    <span className="admin-notif-title">
                      {!isRead && <span className="unread-dot" />}
                      {n.title}
                    </span>
                    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                      <StatusBadge
                        label={n.source === "customer" ? "Customer" : "Rider"}
                        tone={n.source === "customer" ? "blue" : "purple"}
                      />
                      <StatusBadge label={n.severity} tone={severityTone[n.severity]} />
                    </div>
                  </div>
                  <div className="admin-notif-msg">{n.message}</div>
                  <div className="admin-notif-foot">
                    <span>{formatDateTime(n.createdAt)}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
