import React from "react";
import { Icon } from "@/components/Icon";

/**
 * Full-screen split layout for Auth pages on laptops (>=1024px).
 * On phones and tablets (<1024px), `.auth-showcase` is hidden and `.auth-form-pane`
 * behaves as a normal single-column scroll area so mobile/tablet layouts stay unchanged.
 */
export const AuthDesktopShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="page auth-page">
    <aside className="auth-showcase" aria-hidden="true">
      <div className="auth-showcase-inner">
        <div className="auth-brand-row">
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 5,
            }}
          >
            <img src="/logo-mark.png" alt="SwiftSend" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          </div>
          <span style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 20, color: "#FFFFFF" }}>
            SwiftSend
          </span>
        </div>

        <div style={{ marginTop: "auto", marginBottom: "auto" }}>
          <div className="auth-pill">GHANA&apos;S ON-DEMAND DELIVERY NETWORK</div>
          <h1 style={{ fontSize: 34, lineHeight: 1.18, color: "#FFFFFF", marginTop: 14 }}>
            Send anything across town, tracked in real time.
          </h1>
          <p style={{ fontSize: 14.5, lineHeight: 1.65, color: "rgba(255,255,255,0.78)", marginTop: 14 }}>
            Whether you are booking a quick dispatch as a customer or managing deliveries on the road as a rider,
            SwiftSend keeps every trip fast, transparent, and verified.
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature-item">
              <span className="auth-feature-icon"><Icon name="location" size={18} color="#dff3e7" /></span>
              <div>
                <div className="auth-feature-title">Live route &amp; GPS tracking</div>
                <div className="auth-feature-sub">Pin exact pickup and drop-off points anywhere in Ghana</div>
              </div>
            </div>
            <div className="auth-feature-item">
              <span className="auth-feature-icon"><Icon name="bolt" size={18} color="#dff3e7" /></span>
              <div>
                <div className="auth-feature-title">Instant rider matching</div>
                <div className="auth-feature-sub">Bikes, cars, vans, and trucks ready on demand</div>
              </div>
            </div>
            <div className="auth-feature-item">
              <span className="auth-feature-icon"><Icon name="lock" size={18} color="#dff3e7" /></span>
              <div>
                <div className="auth-feature-title">OTP proof of delivery</div>
                <div className="auth-feature-sub">Every handoff verified with a 4-digit receiver code</div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.62)" }}>
          Active across Greater Accra, Ashanti, Western, Northern &amp; all 16 regions
        </div>
      </div>
    </aside>

    <div className="page-scroll auth-form-pane">
      <div className="auth-form-inner">{children}</div>
    </div>
  </div>
);
