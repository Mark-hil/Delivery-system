import React, { createContext, useCallback, useContext, useState } from "react";
import { DeliveryRequest } from "@/types";
import * as api from "@/services/mockApi";
import { PromoValidationResult } from "@/services/mockApi";
import { useAuth } from "@/context/AuthContext";
import { getDefaultScheduledIso, validateScheduledAt } from "@/utils/schedule";

export interface DeliveryDraft {
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat?: number;
  pickupLng?: number;
  dropoffLat?: number;
  dropoffLng?: number;
  packageType: string;
  packageDescription: string;
  weight: string;
  instructions: string;
  deliveryType: "immediate" | "scheduled" | "";
  scheduledAt?: string;
  vehicleType: "bike" | "car" | "van" | "truck" | "";
  promoCode?: string;
}

interface DeliveryContextValue {
  draft: DeliveryDraft;
  setDraft: (d: Partial<DeliveryDraft>) => void;
  estimate: Awaited<ReturnType<typeof api.estimateDelivery>> | null;
  appliedPromo: PromoValidationResult | null;
  promoError: string | null;
  validatingPromo: boolean;
  applyPromoCode: (code: string, overrideSubtotal?: number) => Promise<PromoValidationResult | null>;
  clearPromoCode: () => void;
  current: DeliveryRequest | null;
  setCurrent: (d: DeliveryRequest | null) => void;
  loadingEstimate: boolean;
  loadingMatch: boolean;
  fetchEstimate: () => Promise<void>;
  confirmRequest: (paymentMethod?: "mobile_money" | "card") => Promise<DeliveryRequest | undefined>;
  waitForMatch: () => Promise<DeliveryRequest | null>;
  finishDelivery: () => Promise<void>;
  cancelCurrentDelivery: () => Promise<void>;
  resetFlow: () => void;
}

const defaultDraft: DeliveryDraft = {
  pickupAddress: "",
  dropoffAddress: "",
  packageType: "",
  packageDescription: "",
  weight: "",
  instructions: "",
  deliveryType: "",
  scheduledAt: undefined,
  vehicleType: "",
  promoCode: "",
};

const DeliveryContext = createContext<DeliveryContextValue | undefined>(undefined);

export const DeliveryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { session } = useAuth();
  const userId = session?.user.id ?? "guest";

  const [draft, setDraftState] = useState<DeliveryDraft>(defaultDraft);
  const [estimate, setEstimate] = useState<DeliveryContextValue["estimate"]>(null);
  const [appliedPromo, setAppliedPromo] = useState<PromoValidationResult | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [validatingPromo, setValidatingPromo] = useState(false);
  const [current, setCurrent] = useState<DeliveryRequest | null>(null);
  const [loadingEstimate, setLoadingEstimate] = useState(false);
  const [loadingMatch, setLoadingMatch] = useState(false);

  const setDraft = useCallback((d: Partial<DeliveryDraft>) => {
    setDraftState((prev) => {
      const next: DeliveryDraft = { ...prev, ...d };
      if (d.deliveryType === "immediate" && d.scheduledAt === undefined) {
        next.scheduledAt = undefined;
      } else if (next.deliveryType === "scheduled" && next.scheduledAt === undefined) {
        next.scheduledAt = getDefaultScheduledIso();
      }
      return next;
    });
  }, []);

  const applyPromoCode = useCallback(
    async (rawCode: string, overrideSubtotal?: number): Promise<PromoValidationResult | null> => {
      const subtotal = overrideSubtotal ?? estimate?.totalFee ?? 0;
      const trimmed = rawCode.trim().toUpperCase();
      setValidatingPromo(true);
      setPromoError(null);
      try {
        const res = await api.validatePromoCode(trimmed, subtotal, userId);
        if (res.valid) {
          setAppliedPromo(res);
          setDraftState((prev) => ({ ...prev, promoCode: res.code }));
          setPromoError(null);
        } else {
          setAppliedPromo(null);
          setPromoError(res.error ?? "Invalid promo code.");
        }
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not validate promo code.";
        setAppliedPromo(null);
        setPromoError(msg);
        return null;
      } finally {
        setValidatingPromo(false);
      }
    },
    [estimate?.totalFee, userId]
  );

  const clearPromoCode = useCallback(() => {
    setAppliedPromo(null);
    setPromoError(null);
    setDraftState((prev) => ({ ...prev, promoCode: "" }));
  }, []);

  const fetchEstimate = useCallback(async () => {
    if (!draft.pickupAddress.trim() || !draft.dropoffAddress.trim() || !draft.vehicleType) {
      setEstimate(null);
      setLoadingEstimate(false);
      return;
    }

    setLoadingEstimate(true);
    try {
      const result = await api.estimateDelivery({
        pickupAddress: draft.pickupAddress,
        dropoffAddress: draft.dropoffAddress,
        pickupLat: draft.pickupLat,
        pickupLng: draft.pickupLng,
        dropoffLat: draft.dropoffLat,
        dropoffLng: draft.dropoffLng,
        vehicleType: draft.vehicleType,
      });
      setEstimate(result);

      // Re-validate any pre-entered or applied promo against the fresh subtotal
      const activeCode = appliedPromo?.code || draft.promoCode?.trim();
      if (activeCode) {
        const promoRes = await api.validatePromoCode(activeCode, result.totalFee, userId);
        if (promoRes.valid) {
          setAppliedPromo(promoRes);
          setPromoError(null);
        } else {
          setAppliedPromo(null);
          setPromoError(promoRes.error ?? null);
        }
      }
    } finally {
      setLoadingEstimate(false);
    }
  }, [draft, appliedPromo?.code, userId]);

  const confirmRequest = useCallback(
    async (paymentMethod: "mobile_money" | "card" = "mobile_money") => {
      const deliveryType = draft.deliveryType;
      const vehicleType = draft.vehicleType;
      if (
        !estimate ||
        !draft.pickupAddress.trim() ||
        !draft.dropoffAddress.trim() ||
        !draft.packageType.trim() ||
        !draft.packageDescription.trim() ||
        !deliveryType ||
        !vehicleType
      ) {
        return undefined;
      }
      if (deliveryType === "scheduled") {
        const scheduleErr = validateScheduledAt(draft.scheduledAt);
        if (scheduleErr) {
          throw new Error(scheduleErr);
        }
      }
      const hasValidPromo = Boolean(appliedPromo?.valid && appliedPromo.discountAmount > 0);
      const { promoCode: _unusedPromo, scheduledAt, ...cleanDraft } = draft;
      const finalTotal = hasValidPromo ? appliedPromo!.finalTotal : estimate.totalFee;

      const delivery = await api.requestRider({
        ...cleanDraft,
        deliveryType,
        ...(deliveryType === "scheduled" && scheduledAt ? { scheduledAt } : {}),
        vehicleType,
        distanceKm: estimate.distanceKm,
        etaMinutes: estimate.etaMinutes,
        baseFee: estimate.baseFee,
        distanceFee: estimate.distanceFee,
        serviceFee: estimate.serviceFee,
        ...(hasValidPromo
          ? {
              originalTotalFee: estimate.totalFee,
              promoCode: appliedPromo!.code,
              discountAmount: appliedPromo!.discountAmount,
            }
          : {}),
        totalFee: finalTotal,
        paymentMethod,
      });
      if (hasValidPromo && appliedPromo?.code) {
        api.markPromoCodeUsed(appliedPromo.code, userId);
      }
      setCurrent(delivery);
      return delivery;
    },
    [draft, estimate, appliedPromo, userId]
  );

  const waitForMatch = useCallback(async () => {
    if (!current) return null;
    setLoadingMatch(true);
    try {
      const matched = await api.matchRider(current);
      if (matched && matched.status !== "searching") {
        setCurrent(matched);
        return matched;
      }
      return null;
    } finally {
      setLoadingMatch(false);
    }
  }, [current]);

  const finishDelivery = useCallback(async () => {
    if (!current) return;
    const done = await api.completeDelivery(current);
    setCurrent(done);
  }, [current]);

  const resetFlow = useCallback(() => {
    setDraftState(defaultDraft);
    setEstimate(null);
    setAppliedPromo(null);
    setPromoError(null);
    setCurrent(null);
  }, []);

  const cancelCurrentDelivery = useCallback(async () => {
    if (current?.id) {
      await api.cancelDelivery(current.id);
    }
    setDraftState(defaultDraft);
    setEstimate(null);
    setAppliedPromo(null);
    setPromoError(null);
    setCurrent(null);
  }, [current?.id]);

  const value: DeliveryContextValue = {
    draft,
    setDraft,
    estimate,
    appliedPromo,
    promoError,
    validatingPromo,
    applyPromoCode,
    clearPromoCode,
    current,
    setCurrent,
    loadingEstimate,
    loadingMatch,
    fetchEstimate,
    confirmRequest,
    waitForMatch,
    finishDelivery,
    cancelCurrentDelivery,
    resetFlow,
  };

  return <DeliveryContext.Provider value={value}>{children}</DeliveryContext.Provider>;
};

export function useDelivery(): DeliveryContextValue {
  const ctx = useContext(DeliveryContext);
  if (!ctx) throw new Error("useDelivery must be used within a DeliveryProvider");
  return ctx;
}
