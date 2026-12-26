import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { POLICY_DOCUMENTS } from "@/services/policy";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { isNativeMobile } from "@/services/nativeBridge";

const pageWrapStyle: React.CSSProperties = {
  minHeight: "100vh",
  background: "#F8FAFC",
  padding: "28px 18px 60px",
};

const cardWrapStyle: React.CSSProperties = {
  maxWidth: 760,
  margin: "0 auto",
  background: "white",
  borderRadius: 20,
  padding: "28px 24px",
  border: "1px solid #E2E8F0",
  boxShadow: "0 6px 24px rgba(15, 23, 42, 0.05)",
};

export const PublicPrivacyPolicyPage: React.FC = () => {
  const doc = POLICY_DOCUMENTS.privacy;
  return (
    <div style={pageWrapStyle}>
      <div style={cardWrapStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <Link to="/" className="link-text" style={{ fontSize: 13 }}>← Back to SwiftSend</Link>
          <span className="muted" style={{ fontSize: 12 }}>Version {doc.version} · {doc.effectiveDate}</span>
        </div>
        <h1 style={{ fontSize: 24, marginBottom: 18 }}>{doc.title}</h1>
        {doc.sections.map((s) => (
          <section key={s.heading} style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: 15.5, marginBottom: 6, color: "#0F172A" }}>{s.heading}</h2>
            <p style={{ fontSize: 13.5, lineHeight: 1.65, color: "#475569" }}>{s.text}</p>
          </section>
        ))}
      </div>
    </div>
  );
};

export const PublicTermsPage: React.FC = () => {
  const [tab, setTab] = useState<"customer" | "rider">("customer");
  const doc = POLICY_DOCUMENTS[tab];
  return (
    <div style={pageWrapStyle}>
      <div style={cardWrapStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <Link to="/" className="link-text" style={{ fontSize: 13 }}>← Back to SwiftSend</Link>
          <span className="muted" style={{ fontSize: 12 }}>Version {doc.version} · {doc.effectiveDate}</span>
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            className={`filter-chip ${tab === "customer" ? "selected" : ""}`}
            onClick={() => setTab("customer")}
          >
            Customer Terms
          </button>
          <button
            type="button"
            className={`filter-chip ${tab === "rider" ? "selected" : ""}`}
            onClick={() => setTab("rider")}
          >
            Rider Terms
          </button>
        </div>
        <h1 style={{ fontSize: 24, marginBottom: 18 }}>{doc.title}</h1>
        {doc.sections.map((s) => (
          <section key={s.heading} style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: 15.5, marginBottom: 6, color: "#0F172A" }}>{s.heading}</h2>
            <p style={{ fontSize: 13.5, lineHeight: 1.65, color: "#475569" }}>{s.text}</p>
          </section>
        ))}
      </div>
    </div>
  );
};

export const PublicAccountDeletionPage: React.FC = () => {
  const navigate = useNavigate();
  const { session, deleteAccount } = useAuth();
  const { toast, confirm } = useUI();
  const [busy, setBusy] = useState(false);

  const handleDelete = async () => {
    const ok = await confirm({
      title: "Delete SwiftSend Account",
      message:
        "This permanently closes your account, revokes active sessions, and deletes personal details and uploaded documents. Active deliveries or pending payouts must finish first.",
      confirmLabel: "Permanently Delete Account",
      destructive: true,
    });
    if (!ok) return;

    setBusy(true);
    try {
      const msg = await deleteAccount();
      toast(msg);
      navigate("/login", { replace: true });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={pageWrapStyle}>
      <div style={cardWrapStyle}>
        <Link to="/" className="link-text" style={{ fontSize: 13 }}>← Back to SwiftSend</Link>
        <h1 style={{ fontSize: 24, margin: "14px 0 10px" }}>SwiftSend Account &amp; Data Deletion</h1>
        <p style={{ fontSize: 14, lineHeight: 1.65, color: "#475569", marginBottom: 16 }}>
          You can permanently close your SwiftSend Customer or Rider account at any time from inside the app
          (<strong>Profile → Delete Account</strong>) or directly from this page while signed in.
        </p>

        <div style={{ padding: 16, borderRadius: 14, background: "#F8FAFC", border: "1px solid #E2E8F0", marginBottom: 18 }}>
          <h3 style={{ fontSize: 14, marginBottom: 8 }}>What happens when you delete your account</h3>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7, color: "#475569" }}>
            <li>Your name, phone number, email, login tokens, push notification tokens, and rider KYC documents/selfie are removed or anonymized immediately.</li>
            <li>Accounts with no prior orders or transactions are deleted completely; completed transaction/delivery ledger records may be retained in anonymized form for legal and tax compliance.</li>
            <li>If you have an active delivery or pending rider payout, complete or cancel it first.</li>
          </ul>
        </div>

        {session ? (
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={handleDelete}
          >
            {busy ? "Deleting account…" : `Delete Account (${session.user.email})`}
          </button>
        ) : (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" className="btn btn-primary" onClick={() => navigate("/login")}>
              Sign in to Delete Account
            </button>
            <span className="muted" style={{ fontSize: 12.5 }}>
              Or email <a className="link-text" href="mailto:support@swiftsend.app">support@swiftsend.app</a>
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const MobilePaymentReturnPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [statusText, setStatusText] = useState("Confirming your Paystack payment…");
  const reference = searchParams.get("reference") || searchParams.get("trxref") || "";

  useEffect(() => {
    let active = true;
    const targetDeepLink = reference
      ? `swiftsend://payment-return?reference=${encodeURIComponent(reference)}`
      : "swiftsend://payment-return";

    // If opened in an external browser on iOS/Android, attempt deep link back into the native app
    if (!isNativeMobile() && reference) {
      window.location.href = targetDeepLink;
    }

    (async () => {
      if (reference) {
        try {
          await api.verifyPaystackPayment(reference);
          if (active) setStatusText("Payment confirmed! Returning to SwiftSend…");
        } catch {
          if (active) setStatusText("Payment processed. Return to SwiftSend to track your delivery.");
        }
      }
      if (isNativeMobile()) {
        navigate("/customer/searching", { replace: true });
      }
    })();

    return () => {
      active = false;
    };
  }, [reference, navigate]);

  return (
    <div style={pageWrapStyle}>
      <div style={{ ...cardWrapStyle, textAlign: "center", maxWidth: 460 }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>✅</div>
        <h2 style={{ fontSize: 20, marginBottom: 8 }}>{statusText}</h2>
        {reference && (
          <p className="muted" style={{ fontSize: 12.5, marginBottom: 18 }}>
            Reference: {reference}
          </p>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {reference && (
            <a
              href={`swiftsend://payment-return?reference=${encodeURIComponent(reference)}`}
              className="btn btn-primary"
              style={{ textDecoration: "none" }}
            >
              Return to SwiftSend App
            </a>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate("/customer/searching", { replace: true })}
          >
            Continue in Browser
          </button>
        </div>
      </div>
    </div>
  );
};

