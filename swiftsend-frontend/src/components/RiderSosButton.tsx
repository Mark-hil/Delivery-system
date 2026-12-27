import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRiderJob } from "@/context/RiderJobContext";
import { useUI } from "@/context/UIContext";
import { triggerRiderSos } from "@/services/mockApi";
import { RiderUser } from "@/types";

export const RiderSosButton: React.FC = () => {
  const { session } = useAuth();
  const { riderLocation } = useRiderJob();
  const { confirm, toast } = useUI();
  const rider = session?.user as RiderUser | undefined;
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentToSupport, setSentToSupport] = useState(false);

  const activate = async () => {
    const ok = await confirm({
      title: "Send emergency SOS?",
      message: "This records and alerts the SwiftSend safety team with your current location.",
      confirmLabel: "Send SOS",
      destructive: true,
    });
    if (!ok) return;

    setSending(true);
    let lat: number | null = null;
    let lng: number | null = null;
    if (navigator.geolocation) {
      const position = await new Promise<GeolocationPosition | null>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          resolve,
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
        );
      });
      lat = position?.coords.latitude ?? null;
      lng = position?.coords.longitude ?? null;
    }

    try {
      const result = await triggerRiderSos({
        riderId: rider?.id ?? "unknown",
        riderName: rider?.fullName ?? "Rider",
        riderPhone: rider?.phone ?? "Unknown",
        lat,
        lng,
        locationLabel: riderLocation?.label ?? null,
      });
      setSentToSupport(result.synced);
      toast(
        result.synced
          ? "SOS alert sent to SwiftSend safety support."
          : "SOS could not reach support. It was saved on this device only."
      );
      setOpen(true);
    } catch (error) {
      setSentToSupport(false);
      toast(
        error instanceof Error
          ? `SOS could not be sent to support: ${error.message}`
          : "SOS could not be sent to support."
      );
      setOpen(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={activate}
        disabled={sending}
        aria-label="Send SOS emergency alert"
        style={{
          position: "fixed",
          right: 18,
          bottom: 88,
          zIndex: 80,
          width: 58,
          height: 58,
          borderRadius: "50%",
          border: "3px solid white",
          background: "#DC2626",
          color: "white",
          fontWeight: 900,
          fontSize: 13,
          boxShadow: "0 8px 24px rgba(220,38,38,.35)",
          cursor: "pointer",
        }}
      >
        {sending ? "…" : "SOS"}
      </button>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-sheet" style={{ maxWidth: 380 }} onClick={(event) => event.stopPropagation()}>
            <div className="modal-header"><h3>Emergency help</h3><button type="button" onClick={() => setOpen(false)}>✕</button></div>
            <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
              {sentToSupport
                ? "SwiftSend has recorded your SOS alert. If you are in immediate danger, call emergency services now."
                : "SwiftSend has not confirmed receipt of your alert. If you are in immediate danger, call emergency services now."}
            </p>
            <a className="btn btn-primary" href="tel:112" style={{ marginBottom: 8 }}>Call National Emergency 112</a>
            <a className="btn" href="tel:191" style={{ background: "#EFF6FF", color: "#185ABC", marginBottom: 8 }}>Call Ghana Police 191</a>
            <a className="btn" href="tel:193" style={{ background: "#FFF7ED", color: "#9A4B0A" }}>Call Ghana Fire Service 193</a>
          </div>
        </div>
      )}
    </>
  );
};
