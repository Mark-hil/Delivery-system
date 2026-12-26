import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { storage } from "@/services/storage";

export const SplashPage: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => {
      const seen = storage.getJSON<boolean>(storage.keys.onboardingSeen);
      navigate(seen ? "/login" : "/onboarding", { replace: true });
    }, 900);
    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div
      className="page auth-splash-page"
      style={{
        alignItems: "center",
        justifyContent: "center",
        background: "var(--green-dark)",
        display: "flex",
        flexDirection: "column",
        padding: 24,
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: 24,
          padding: "18px 26px",
          boxShadow: "0 18px 40px rgba(0, 0, 0, 0.22)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <img
          src="/logo.png"
          alt="SwiftSend — Your Goods. Our Priority."
          style={{ width: 170, height: "auto", objectFit: "contain", display: "block" }}
        />
      </div>
      <div className="spinner" style={{ marginTop: 28, borderColor: "rgba(255,255,255,0.3)", borderTopColor: "white" }} />
    </div>
  );
};
