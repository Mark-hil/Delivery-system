import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/Button";
import { AuthDesktopShell } from "@/components/AuthDesktopShell";
import { Icon, IconName } from "@/components/Icon";
import { storage } from "@/services/storage";

const pages: { icon: IconName; title: string; desc: string }[] = [
  { icon: "truck", title: "Fast delivery, every time", desc: "Request a rider in seconds and watch your package move across town." },
  { icon: "location", title: "Track your rider", desc: "See exactly where they are on the map, from pickup to your door." },
  { icon: "lock", title: "Secure payments", desc: "Pay quickly via Mobile Money or card with verified OTP handoff." },
];

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const page = pages[index];
  const isLast = index === pages.length - 1;

  const finish = () => {
    storage.setJSON(storage.keys.onboardingSeen, true);
    navigate("/login", { replace: true });
  };

  return (
    <AuthDesktopShell>
      <div className="auth-hero">
        <div
          style={{
            width: 112,
            height: 112,
            borderRadius: 32,
            background: "rgba(255, 255, 255, 0.14)",
            border: "1px solid rgba(255, 255, 255, 0.24)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 14px 32px rgba(0, 0, 0, 0.18)",
          }}
        >
          <Icon name={page.icon} size={56} color="#ffffff" />
        </div>
      </div>
      <div className="auth-copy">
        <h2>{page.title}</h2>
        <p>{page.desc}</p>
      </div>
      <div className="dots-row">
        {pages.map((_, i) => (
          <span key={i} className={i === index ? "active" : ""} onClick={() => setIndex(i)} />
        ))}
      </div>
      <div style={{ padding: "0 22px" }}>
        <Button label={isLast ? "Get started" : "Next"} onClick={() => (isLast ? finish() : setIndex(index + 1))} />
      </div>
      {!isLast && (
        <p className="text-center" style={{ marginTop: 10 }}>
          <button className="muted" style={{ background: "none", border: "none", fontWeight: 600, fontSize: 12.5 }} onClick={finish}>
            Skip
          </button>
        </p>
      )}
    </AuthDesktopShell>
  );
};
