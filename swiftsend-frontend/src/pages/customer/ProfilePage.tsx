import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import { CustomerUser } from "@/types";
import { POLICY_DOCUMENTS } from "@/services/policy";
import { PolicyModal } from "@/components/PolicyModal";
import { ProfilePhotoEditor } from "@/components/ProfilePhoto";
import { Icon, IconName } from "@/components/Icon";

const NOTIF_PREFS_KEY = "swiftsend_customer_notif_prefs";

interface NotifPrefs {
  deliveryUpdates: boolean;
  promoAlerts: boolean;
  receiptEmails: boolean;
}

function loadNotifPrefs(): NotifPrefs {
  try {
    const raw = localStorage.getItem(NOTIF_PREFS_KEY);
    if (raw) return JSON.parse(raw) as NotifPrefs;
  } catch {
    // ignore
  }
  return { deliveryUpdates: true, promoAlerts: true, receiptEmails: true };
}

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { session, signOut, deleteAccount } = useAuth();
  const { toast, confirm } = useUI();
  const customer = session?.user as CustomerUser;

  const [notifOpen, setNotifOpen] = useState(false);
  const [paymentMethodsOpen, setPaymentMethodsOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [policyModal, setPolicyModal] = useState<"customer" | "privacy" | null>(null);
  const [prefs, setPrefs] = useState<NotifPrefs>(loadNotifPrefs);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const togglePref = (key: keyof NotifPrefs) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    toast("Notification preference updated.");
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

  const handleDeleteAccount = async () => {
    const ok = await confirm({
      title: "Delete account",
      message:
        "This permanently closes your SwiftSend account and deletes your personal details. Any active deliveries must finish first.",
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

  const menu = [
    { icon: "orders", label: "My Deliveries", action: () => navigate("/customer/orders") },
    { icon: "reports", label: "Reports & Receipts", action: () => navigate("/customer/reports") },
    { icon: "payments", label: "Payment Methods", action: () => setPaymentMethodsOpen(true) },
    { icon: "notifications", label: "Notification Settings", action: () => setNotifOpen(true) },
    { icon: "support", label: "Support", action: () => setSupportOpen(true) },
    { icon: "policy", label: "Customer Policy", action: () => setPolicyModal("customer") },
    { icon: "security", label: "Privacy Policy", action: () => setPolicyModal("privacy") },
  ] satisfies { icon: IconName; label: string; action: () => void }[];

  return (
    <div className="laptop-two-col" style={{ padding: 0 }}>
      <div className="laptop-card" style={{ textAlign: "center", padding: "28px 22px" }}>
        <ProfilePhotoEditor name={customer?.fullName ?? ""} photoUrl={customer?.profilePhotoUrl} />
        <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{customer?.phone}</div>
        {customer?.email && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{customer.email}</div>}
      </div>

      <div className="laptop-card flush-x">
        {menu.map((m) => (
          <button key={m.label} type="button" className="menu-row" onClick={m.action}>
            <div className="icon-wrap"><Icon name={m.icon} size={17} color="var(--ink-soft)" /></div>
            <span className="label">{m.label}</span>
            <span className="muted">›</span>
          </button>
        ))}

<<<<<<< HEAD
        <button type="button" className="menu-row" style={{ borderBottom: "none" }} onClick={handleLogout}>
          <div className="icon-wrap"><Icon name="logout" size={17} color="var(--danger)" /></div>
=======
        <button type="button" className="menu-row" onClick={handleLogout}>
          <div className="icon-wrap">↪</div>
>>>>>>> 804c956 (feat: integrate native push notifications and account deletion functionality)
          <span className="label" style={{ color: "var(--danger)" }}>Logout</span>
        </button>

        <button
          type="button"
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

      {paymentMethodsOpen && (
        <div className="modal-backdrop" onClick={() => setPaymentMethodsOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Payment Methods</h3>
              <button type="button" onClick={() => setPaymentMethodsOpen(false)} aria-label="Close">✕</button>
            </div>
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 14 }}>
              SwiftSend processes all customer delivery payments directly per booking via Paystack:
            </p>
            <div className="kv-row">
              <span className="k">Mobile Money</span>
              <span className="v">MTN MoMo · Telecel Cash · AT Money</span>
            </div>
            <div className="kv-row">
              <span className="k">Bank Cards</span>
              <span className="v">Visa · Mastercard</span>
            </div>
            <div className="kv-row" style={{ borderBottom: "none" }}>
              <span className="k">Receipts</span>
              <span className="v">Instant PDF download after checkout</span>
            </div>
          </div>
        </div>
      )}

      {notifOpen && (
        <div className="modal-backdrop" onClick={() => setNotifOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Notification Settings</h3>
              <button type="button" onClick={() => setNotifOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="kv-row" style={{ alignItems: "center", padding: "10px 0" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Delivery Status Updates</div>
                <div className="muted" style={{ fontSize: 11.5 }}>Rider dispatch, pickup &amp; arrival alerts</div>
              </div>
              <button type="button" className={`switch ${prefs.deliveryUpdates ? "on" : ""}`} onClick={() => togglePref("deliveryUpdates")}>
                <span className="knob" />
              </button>
            </div>
            <div className="kv-row" style={{ alignItems: "center", padding: "10px 0" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Promo &amp; Discount Alerts</div>
                <div className="muted" style={{ fontSize: 11.5 }}>New discount codes and seasonal offers</div>
              </div>
              <button type="button" className={`switch ${prefs.promoAlerts ? "on" : ""}`} onClick={() => togglePref("promoAlerts")}>
                <span className="knob" />
              </button>
            </div>
            <div className="kv-row" style={{ alignItems: "center", padding: "10px 0", borderBottom: "none" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Payment Receipts</div>
                <div className="muted" style={{ fontSize: 11.5 }}>Confirmation summaries for completed orders</div>
              </div>
              <button type="button" className={`switch ${prefs.receiptEmails ? "on" : ""}`} onClick={() => togglePref("receiptEmails")}>
                <span className="knob" />
              </button>
            </div>
          </div>
        </div>
      )}

      {supportOpen && (
        <div className="modal-backdrop" onClick={() => setSupportOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>SwiftSend Support</h3>
              <button type="button" onClick={() => setSupportOpen(false)} aria-label="Close">✕</button>
            </div>
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 14 }}>
              Need help with an active delivery, payment receipt, or promo code? Reach our dispatch team directly:
            </p>
            <div className="kv-row">
              <span className="k">Support Email</span>
              <a className="v link-text" href="mailto:support@swiftsend.app">support@swiftsend.app</a>
            </div>
            <div className="kv-row">
              <span className="k">Dispatch Hotline</span>
              <a className="v link-text" href="tel:+233302000111">+233 30 200 0111</a>
            </div>
            <div className="kv-row" style={{ borderBottom: "none" }}>
              <span className="k">Operating Hours</span>
              <span className="v">Mon–Sun · 6:00 AM – 10:00 PM</span>
            </div>
          </div>
        </div>
      )}
      <PolicyModal document={policyModal ? POLICY_DOCUMENTS[policyModal] : null} onClose={() => setPolicyModal(null)} />
    </div>
  );
};
