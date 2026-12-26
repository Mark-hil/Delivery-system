import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TopBar } from "@/components/TopBar";
import { OtpInput } from "@/components/OtpInput";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useRiderJob } from "@/context/RiderJobContext";
import { useUI } from "@/context/UIContext";

export const ProofOfDeliveryPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeJob, confirmDelivery, clearJob } = useRiderJob();
  const { toast } = useUI();
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      const ok = await confirmDelivery(otp);
      if (!ok) {
        toast("Incorrect code. Ask the receiver for the correct 4-digit code.");
        return;
      }
      clearJob();
      toast("Delivery confirmed — nice work!");
      navigate("/rider/dashboard", { replace: true });
    } catch (err: any) {
      toast(err?.message || "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page flow-page">
      <div className="page-scroll">
        <TopBar title="Proof of delivery" />
        <div className="laptop-two-col">
          <div className="laptop-card">
            <h3 style={{ fontSize: 16, marginBottom: 10 }}>Delivery verification</h3>
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.55, marginBottom: 14 }}>
              Confirm handoff with the receiver using their 4-digit SwiftSend OTP before completing the job.
            </p>
            {activeJob && (
              <div style={{ padding: 14, borderRadius: 14, background: "#F1F5F9" }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>
                  Delivery #{activeJob.trackingNumber || activeJob.id.slice(0, 8)}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Customer: {activeJob.customerName} {activeJob.customerPhone ? `(${activeJob.customerPhone})` : ""}
                </div>
              </div>
            )}
          </div>

          <div className="laptop-card flush-x">
            <div style={{ padding: "4px 22px 12px", display: "flex", alignItems: "center", gap: 8 }}>
              <Icon name="lock" size={16} color="var(--green-dark)" />
              <span style={{ fontWeight: 700, fontSize: 13.5 }}>Receiver 4-Digit OTP</span>
            </div>
            <OtpInput length={4} value={otp} onChange={setOtp} />
            <p className="muted text-center" style={{ fontSize: 12, margin: "0 22px" }}>
              Ask the receiver for the 4-digit verification code shown in their SwiftSend app
            </p>
            <div style={{ padding: "16px 22px 0" }}>
              <Button label="Confirm delivery" onClick={submit} loading={loading} disabled={otp.length < 4} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
