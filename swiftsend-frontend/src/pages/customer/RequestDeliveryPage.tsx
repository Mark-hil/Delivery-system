import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TopBar } from "@/components/TopBar";
import { TextField } from "@/components/TextField";
import { Button } from "@/components/Button";
import { MapBlock } from "@/components/MapBlock";
import { Icon, IconName } from "@/components/Icon";
import { useDelivery } from "@/context/DeliveryContext";
import { useUI } from "@/context/UIContext";
import { detectUserLocationInGhana } from "@/services/geoService";
import {
  combineLocalInputsToIso,
  formatScheduledWindow,
  getDefaultScheduledIso,
  getScheduleBounds,
  getSchedulePresets,
  splitIsoToLocalInputs,
  validateScheduledAt,
} from "@/utils/schedule";

const vehicles: { key: "bike" | "car" | "van" | "truck"; label: string; icon: IconName }[] = [
  { key: "bike", label: "Bike", icon: "bike" },
  { key: "car", label: "Car", icon: "car" },
  { key: "van", label: "Van", icon: "van" },
  { key: "truck", label: "Truck", icon: "truck" },
];

export const RequestDeliveryPage: React.FC = () => {
  const navigate = useNavigate();
  const { draft, setDraft } = useDelivery();
  const { toast } = useUI();
  const [detectingGps, setDetectingGps] = useState(false);
  const [scheduleTouched, setScheduleTouched] = useState(false);

  const initialInputs = splitIsoToLocalInputs(draft.scheduledAt);
  const [dateInput, setDateInput] = useState(initialInputs.date);
  const [timeInput, setTimeInput] = useState(initialInputs.time);

  useEffect(() => {
    if (draft.deliveryType === "scheduled") {
      if (draft.scheduledAt === undefined) {
        const defaultIso = getDefaultScheduledIso();
        setDraft({ scheduledAt: defaultIso });
        const parts = splitIsoToLocalInputs(defaultIso);
        setDateInput(parts.date);
        setTimeInput(parts.time);
      } else if (draft.scheduledAt) {
        const parts = splitIsoToLocalInputs(draft.scheduledAt);
        if (parts.date) setDateInput(parts.date);
        if (parts.time) setTimeInput(parts.time);
      }
    } else {
      setDateInput("");
      setTimeInput("");
      setScheduleTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.deliveryType, draft.scheduledAt]);

  const scheduleBounds = useMemo(() => getScheduleBounds(), []);
  const schedulePresets = useMemo(() => getSchedulePresets(), [draft.deliveryType]);
  const liveScheduleError =
    draft.deliveryType === "scheduled" ? validateScheduledAt(draft.scheduledAt) : null;
  const visibleScheduleError = scheduleTouched ? liveScheduleError : null;

  const updateScheduledInputs = (nextDate: string, nextTime: string) => {
    setScheduleTouched(true);
    setDateInput(nextDate);
    setTimeInput(nextTime);
    const iso = combineLocalInputsToIso(nextDate, nextTime);
    setDraft({ scheduledAt: iso ?? "" });
  };

  const pickupCoords =
    draft.pickupLat != null && draft.pickupLng != null
      ? { lat: draft.pickupLat, lng: draft.pickupLng }
      : undefined;
  const dropoffCoords =
    draft.dropoffLat != null && draft.dropoffLng != null
      ? { lat: draft.dropoffLat, lng: draft.dropoffLng }
      : undefined;

  const handleUseMyLocation = async () => {
    setDetectingGps(true);
    try {
      const loc = await detectUserLocationInGhana();
      if (loc) {
        setDraft({
          pickupAddress: loc.address,
          pickupLat: loc.lat,
          pickupLng: loc.lng,
        });
        toast(`Pickup set to ${loc.address}`);
      } else {
        toast("Could not access device GPS. Please allow browser location access or type your town.");
      }
    } finally {
      setDetectingGps(false);
    }
  };

  const handleContinue = () => {
    const missingFields: string[] = [];
    if (!draft.pickupAddress.trim()) missingFields.push("pickup address");
    if (!draft.dropoffAddress.trim()) missingFields.push("drop-off address");
    if (!draft.packageType.trim()) missingFields.push("package type");
    if (!draft.packageDescription.trim()) missingFields.push("package description");
    if (!draft.deliveryType) missingFields.push("delivery type");
    if (!draft.vehicleType) missingFields.push("vehicle type");

    if (missingFields.length) {
      toast(`Please complete or select: ${missingFields.join(", ")}.`);
      return;
    }

    if (draft.deliveryType === "scheduled") {
      const scheduleErr = validateScheduledAt(draft.scheduledAt);
      if (scheduleErr) {
        setScheduleTouched(true);
        toast(scheduleErr);
        return;
      }
    }

    navigate("/customer/estimate");
  };

  return (
    <div className="page flow-page">
      <div className="page-scroll">
        <TopBar title="Request delivery" />
        <div className="split-layout map-right">
          <div className="split-map">
            <MapBlock
              height={200}
              pickupAddress={draft.pickupAddress}
              dropoffAddress={draft.dropoffAddress}
              pickupCoords={pickupCoords}
              dropoffCoords={dropoffCoords}
              interactivePins
              onPickupChange={({ address, lat, lng }) =>
                setDraft({ pickupAddress: address, pickupLat: lat, pickupLng: lng })
              }
              onDropoffChange={({ address, lat, lng }) =>
                setDraft({ dropoffAddress: address, dropoffLat: lat, dropoffLng: lng })
              }
            />
          </div>

          <div className="split-panel boxed">
            <div style={{ display: "flex", justifyContent: "flex-end", padding: "2px 22px 8px" }}>
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={detectingGps}
                style={{
                  background: "var(--green-soft)",
                  color: "var(--green-dark)",
                  border: "1px solid rgba(22, 163, 74, 0.25)",
                  borderRadius: 999,
                  padding: "5px 12px",
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                {detectingGps ? (
                  <>
                    <Icon name="refresh" size={13} /> Detecting GPS…
                  </>
                ) : (
                  <>
                    <Icon name="location" size={13} /> Use my current location
                  </>
                )}
              </button>
            </div>
            <TextField
              label="Pickup address (Any city or town in Ghana)"
              value={draft.pickupAddress}
              placeholder="e.g. Accra Mall, Tetteh Quarshie, Accra"
              onChange={(v) => setDraft({ pickupAddress: v, pickupLat: undefined, pickupLng: undefined })}
              enablePlacesAutocomplete
              onPlaceSelect={({ address, lat, lng }) =>
                setDraft({ pickupAddress: address, pickupLat: lat, pickupLng: lng })
              }
              dotColor="var(--green)"
            />
            <TextField
              label="Drop-off address (Any city or town in Ghana)"
              value={draft.dropoffAddress}
              placeholder="e.g. Plot 9 Boundary Road, East Legon"
              onChange={(v) => setDraft({ dropoffAddress: v, dropoffLat: undefined, dropoffLng: undefined })}
              enablePlacesAutocomplete
              onPlaceSelect={({ address, lat, lng }) =>
                setDraft({ dropoffAddress: address, dropoffLat: lat, dropoffLng: lng })
              }
              dotColor="var(--danger)"
            />
            <TextField
              label="Package type"
              placeholder="e.g. Documents"
              value={draft.packageType}
              onChange={(v) => setDraft({ packageType: v })}
            />
            <TextField
              label="Package description"
              placeholder="e.g. Sealed envelope, contract papers"
              value={draft.packageDescription}
              onChange={(v) => setDraft({ packageDescription: v })}
            />
            <TextField
              label="Weight (optional)"
              placeholder="e.g. Under 1kg"
              value={draft.weight}
              onChange={(v) => setDraft({ weight: v })}
            />
            <TextField
              label="Special instructions"
              placeholder="e.g. Call on arrival"
              value={draft.instructions}
              onChange={(v) => setDraft({ instructions: v })}
            />
            <TextField
              label="Promo code (optional)"
              placeholder="e.g. SWIFT20"
              value={draft.promoCode ?? ""}
              onChange={(v) => setDraft({ promoCode: v.toUpperCase() })}
            />

            <p style={{ margin: "6px 22px 8px", fontWeight: 600, fontSize: 12, color: "var(--ink-soft)" }}>
              Delivery type (select one)
            </p>
            <div className="chip-row">
              {(["immediate", "scheduled"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`chip ${draft.deliveryType === t ? "selected" : ""}`}
                  onClick={() => setDraft({ deliveryType: t })}
                  style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                >
                  <Icon name={t === "immediate" ? "bolt" : "calendar"} size={14} />
                  {t === "immediate" ? "Immediate" : "Scheduled"}
                </button>
              ))}
            </div>

            {draft.deliveryType === "scheduled" && (
              <div className={`schedule-picker-card ${visibleScheduleError ? "has-error" : ""}`}>
                <div className="schedule-picker-head">
                  <div className="schedule-picker-title">
                    <Icon name="calendar" size={16} color="var(--green-dark)" />
                    <span>Pickup date &amp; time</span>
                  </div>
                  <span className="schedule-picker-badge">
                    {!liveScheduleError && draft.scheduledAt
                      ? formatScheduledWindow(draft.scheduledAt)
                      : "Set pickup window"}
                  </span>
                </div>

                <div className="schedule-presets-row">
                  {schedulePresets.map((preset) => {
                    const isActive =
                      Boolean(draft.scheduledAt) &&
                      Math.abs(new Date(draft.scheduledAt!).getTime() - new Date(preset.iso).getTime()) < 60000;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`schedule-preset-chip ${isActive ? "selected" : ""}`}
                        onClick={() => {
                          setScheduleTouched(true);
                          setDraft({ scheduledAt: preset.iso });
                          const parts = splitIsoToLocalInputs(preset.iso);
                          setDateInput(parts.date);
                          setTimeInput(parts.time);
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="schedule-inputs-grid">
                  <label className="schedule-input-group" htmlFor="scheduled-pickup-date">
                    <span>Pickup date</span>
                    <input
                      id="scheduled-pickup-date"
                      name="scheduledPickupDate"
                      type="date"
                      min={scheduleBounds.minDate}
                      max={scheduleBounds.maxDate}
                      value={dateInput}
                      onChange={(e) => updateScheduledInputs(e.target.value, timeInput)}
                    />
                  </label>
                  <label className="schedule-input-group" htmlFor="scheduled-pickup-time">
                    <span>Pickup time</span>
                    <input
                      id="scheduled-pickup-time"
                      name="scheduledPickupTime"
                      type="time"
                      value={timeInput}
                      onChange={(e) => updateScheduledInputs(dateInput, e.target.value)}
                    />
                  </label>
                </div>

                {visibleScheduleError ? (
                  <div className="schedule-picker-error">
                    <Icon name="alert" size={13} color="var(--danger)" />
                    <span>{visibleScheduleError}</span>
                  </div>
                ) : (
                  <div className="schedule-picker-hint">
                    Schedule at least 15 mins in advance (up to 30 days ahead).
                  </div>
                )}
              </div>
            )}

            <p style={{ margin: "6px 22px 8px", fontWeight: 600, fontSize: 12, color: "var(--ink-soft)" }}>
              Vehicle type (select one)
            </p>
            <div className="chip-row">
              {vehicles.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  className={`chip ${draft.vehicleType === v.key ? "selected" : ""}`}
                  onClick={() => setDraft({ vehicleType: v.key })}
                  style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                >
                  <Icon name={v.icon} size={15} /> {v.label}
                </button>
              ))}
            </div>

            <div style={{ padding: "4px 22px 0" }}>
              <Button label="Continue" onClick={handleContinue} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
