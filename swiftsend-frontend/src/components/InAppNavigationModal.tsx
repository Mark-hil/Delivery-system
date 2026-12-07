import React, { useEffect, useState } from "react";
import { MapBlock, MapNavigationMode } from "@/components/MapBlock";
import {
  Coords,
  fetchOsrmRoute,
  geocodeGhanaAddress,
  RouteStep,
} from "@/services/geoService";

interface Props {
  visible: boolean;
  onClose: () => void;
  navigationMode: Exclude<MapNavigationMode, "preview">;
  pickupAddress: string;
  dropoffAddress: string;
  pickupCoords?: Coords;
  dropoffCoords?: Coords;
  riderCoords?: Coords;
}

function stepIcon(step: RouteStep): string {
  const mod = (step.modifier || "").toLowerCase();
  if (step.type === "arrive") return "🏁";
  if (mod.includes("left")) return "↰";
  if (mod.includes("right")) return "↱";
  if (step.type === "roundabout" || step.type === "rotary") return "↻";
  return "↑";
}

function formatStepDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
}

/**
 * Full-screen in-app Google Maps navigation overlay with live blue direction polyline
 * and turn-by-turn street instructions (never opens an external browser tab).
 */
export const InAppNavigationModal: React.FC<Props> = ({
  visible,
  onClose,
  navigationMode,
  pickupAddress,
  dropoffAddress,
  pickupCoords,
  dropoffCoords,
  riderCoords,
}) => {
  const [steps, setSteps] = useState<RouteStep[]>([]);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [durationMin, setDurationMin] = useState<number | null>(null);
  const [showAllSteps, setShowAllSteps] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;

    (async () => {
      const pickup = await geocodeGhanaAddress(
        pickupAddress,
        { lat: 5.556, lng: -0.1826, label: "Pickup" },
        pickupCoords
      );
      const dropoff = await geocodeGhanaAddress(
        dropoffAddress,
        { lat: 5.6358, lng: -0.1614, label: "Drop-off" },
        dropoffCoords
      );

      const origin: Coords =
        riderCoords != null
          ? riderCoords
          : { lat: pickup.lat, lng: pickup.lng };

      const dest: Coords =
        navigationMode === "to_pickup"
          ? { lat: pickup.lat, lng: pickup.lng }
          : { lat: dropoff.lat, lng: dropoff.lng };

      const route = await fetchOsrmRoute(origin, dest);
      if (cancelled) return;
      setDistanceKm(route.distanceKm);
      setDurationMin(route.durationMin);
      setSteps(
        route.steps && route.steps.length > 0
          ? route.steps
          : [
              {
                instruction:
                  navigationMode === "to_pickup"
                    ? `Head toward ${pickupAddress.split(",")[0]}`
                    : `Follow blue route to ${dropoffAddress.split(",")[0]}`,
                distanceMeters: Math.round(route.distanceKm * 1000),
                durationSec: route.durationMin * 60,
                type: "depart",
              },
              {
                instruction: "Arrive at destination",
                distanceMeters: 0,
                durationSec: 0,
                type: "arrive",
              },
            ]
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [
    visible,
    navigationMode,
    pickupAddress,
    dropoffAddress,
    pickupCoords,
    dropoffCoords,
    riderCoords?.lat,
    riderCoords?.lng,
  ]);

  if (!visible) return null;

  const nextStep = steps[0];
  const destinationLabel =
    navigationMode === "to_pickup"
      ? pickupAddress.split(",")[0]
      : dropoffAddress.split(",")[0];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "#FFFFFF",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top Google Maps turn-by-turn green navigation banner */}
      <div
        style={{
          background: "#0F7A37",
          color: "#FFFFFF",
          padding: "14px 18px",
          display: "flex",
          alignItems: "center",
          gap: 14,
          boxShadow: "0 4px 16px rgba(0,0,0,0.2)",
        }}
      >
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            background: "rgba(255,255,255,0.18)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 22,
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {nextStep ? stepIcon(nextStep) : "↑"}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, opacity: 0.85, fontWeight: 600 }}>
            {navigationMode === "to_pickup" ? "NAVIGATING TO PICKUP" : "NAVIGATING TO DROP-OFF"}
          </div>
          <div
            style={{
              fontSize: 15,
              fontWeight: 700,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {nextStep ? nextStep.instruction : `Heading to ${destinationLabel}`}
          </div>
          {nextStep && nextStep.distanceMeters > 0 && (
            <div style={{ fontSize: 12, opacity: 0.9, marginTop: 1 }}>
              In {formatStepDistance(nextStep.distanceMeters)}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          style={{
            background: "rgba(255,255,255,0.2)",
            color: "#FFFFFF",
            border: "none",
            borderRadius: 10,
            padding: "8px 12px",
            fontSize: 12.5,
            fontWeight: 700,
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          ✕ Exit
        </button>
      </div>

      {/* Full-bleed in-app Google Maps canvas */}
      <div style={{ flex: 1, position: "relative", minHeight: 320, display: "flex" }}>
        <MapBlock
          flat
          routeColor="#4285F4"
          pickupAddress={pickupAddress}
          dropoffAddress={dropoffAddress}
          pickupCoords={pickupCoords}
          dropoffCoords={dropoffCoords}
          riderCoords={riderCoords}
          navigationMode={navigationMode}
        />
      </div>

      {/* Bottom navigation summary & expandable step-by-step directions */}
      <div
        style={{
          background: "#FFFFFF",
          borderTop: "1px solid var(--line)",
          boxShadow: "0 -6px 24px rgba(0,0,0,0.1)",
          padding: "14px 18px 18px",
          maxHeight: showAllSteps ? "48vh" : "auto",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 18, color: "#185ABC", fontWeight: 700 }}>
              {durationMin != null ? `${durationMin} min` : "Calculating…"}
              {distanceKm != null ? ` (${distanceKm} km)` : ""}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              Destination: {destinationLabel}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={() => setShowAllSteps((v) => !v)}
              style={{
                background: "#EFF6FF",
                color: "#185ABC",
                border: "none",
                borderRadius: 12,
                padding: "9px 14px",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {showAllSteps ? "Hide steps" : `Steps (${steps.length})`}
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: "var(--ink)",
                color: "#FFFFFF",
                border: "none",
                borderRadius: 12,
                padding: "9px 14px",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Back to job
            </button>
          </div>
        </div>

        {showAllSteps && steps.length > 0 && (
          <div
            style={{
              marginTop: 12,
              overflowY: "auto",
              borderTop: "1px solid var(--line)",
              paddingTop: 8,
            }}
          >
            {steps.map((s, idx) => (
              <div
                key={idx}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "8px 0",
                  borderBottom: "1px solid var(--line)",
                  fontSize: 12.5,
                }}
              >
                <span
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    background: "#EFF6FF",
                    color: "#185ABC",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {stepIcon(s)}
                </span>
                <span style={{ flex: 1, fontWeight: 500 }}>{s.instruction}</span>
                {s.distanceMeters > 0 && (
                  <span className="muted" style={{ fontSize: 11.5 }}>
                    {formatStepDistance(s.distanceMeters)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

