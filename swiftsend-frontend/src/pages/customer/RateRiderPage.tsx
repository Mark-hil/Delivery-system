import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/Button";
import { StarRating } from "@/components/Misc";
import { useDelivery } from "@/context/DeliveryContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";

export const RateRiderPage: React.FC = () => {
  const navigate = useNavigate();
  const { current, resetFlow } = useDelivery();
  const { toast } = useUI();
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      if (current?.id) {
        await api.submitRating(current.id, stars, comment);
      }
      toast("Thank you for rating your rider!");
      resetFlow();
      navigate("/customer/home", { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not submit rating";
      toast(msg);
      resetFlow();
      navigate("/customer/home", { replace: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page flow-page">
      <div className="page-scroll">
        <div className="laptop-two-col">
          <div className="laptop-card" style={{ textAlign: "center", paddingTop: 26 }}>
            <div style={{ width: 76, height: 76, borderRadius: 38, background: "var(--yellow)", margin: "0 auto 12px" }} />
            <h3 style={{ fontSize: 18 }}>Rate {current?.riderName ?? "your rider"}</h3>
            <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>How was your delivery experience?</p>
          </div>

          <div className="laptop-card">
            <StarRating value={stars} onChange={setStars} />

            <label htmlFor="delivery-comment" style={{ display: "block", margin: "0 22px 8px", fontWeight: 600, fontSize: 12, color: "var(--ink-soft)" }}>Add a comment (optional)</label>
            <div className="field" style={{ margin: "0 22px 18px" }}>
              <textarea
                id="delivery-comment"
                name="deliveryComment"
                placeholder="Fast and careful with the package…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                style={{ border: "1.4px solid var(--line)", borderRadius: 14, padding: 14, width: "100%", fontSize: 12.5 }}
              />
            </div>

            <div style={{ padding: "0 22px" }}>
              <Button label="Submit rating" onClick={submit} loading={loading} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
