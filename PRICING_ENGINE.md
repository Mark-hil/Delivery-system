# SwiftSend Delivery Pricing & Rider Payout Engine

SwiftSend uses a configurable, distance- and vehicle-tiered pricing engine that separates **what the customer pays** from **what the rider earns**, while snapshotting every delivery's fee breakdown at order creation time.

---

## 1. Pricing Formula

```text
billableKm   = max(0, distanceKm - tariff.includedKm)
deliveryFee  = tariff.baseFee + (billableKm * tariff.perKmRate)
deliveryFee  = deliveryFee * surgeMultiplier          (1.0 when surge is off or outside peakHours)
deliveryFee  = max(deliveryFee, tariff.minFee)
if distanceKm <= capDistanceKm:
    deliveryFee = min(deliveryFee, tariff.maxFee)     (intra-city cap only)
totalFee     = deliveryFee + serviceFee
riderPayout  = deliveryFee * (riderCommissionPercent / 100)
platformFee  = totalFee - riderPayout
```

### Key Guarantees
- **Included Base Distance:** Each vehicle's `baseFee` covers the first `includedKm` (e.g., 3 km for bikes/cars/vans, 5 km for trucks). Customers are only charged `perKmRate` for distance **beyond** `includedKm`.
- **Intra-City Cap vs. Intercity:** Trips up to `capDistanceKm` (default **50 km**) are capped at the vehicle's `maxFee` to protect urban customers. Long-distance intercity trips beyond `capDistanceKm` (e.g., Kumasi → Accra) are billed at the full per-km rate with no cap.
- **Peak-Hour / Rain Surge:** When `surgeEnabled` is `true` and the current time in `Africa/Accra` falls within any configured `peakHours` window (default `07:00-09:00,17:00-19:00`), `deliveryFee` is multiplied by `surgeMultiplier` (default `1.5×`).
- **Fee Snapshot:** When a delivery is created (`POST /api/deliveries/request`), `baseFee`, `distanceFee`, `serviceFee`, `totalFee`, `surgeMultiplier`, `riderPayout`, and `platformFee` are saved on the `Delivery` row. Subsequent admin tariff edits never alter in-flight or completed orders.

---

## 2. Default Vehicle Tariffs (GH₵)

Seeded into the `VehicleTariff` table via `swiftsend-backend/prisma/seed.ts` and editable by admins:

| Vehicle | Base Fee | Included km | Per km (extra) | Min Fee | Max Cap (≤ 50 km) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Bike** | GH₵15.00 | 3 km | GH₵2.50 | GH₵15.00 | GH₵60.00 |
| **Car** | GH₵25.00 | 3 km | GH₵3.50 | GH₵25.00 | GH₵120.00 |
| **Van** | GH₵40.00 | 3 km | GH₵5.00 | GH₵40.00 | GH₵200.00 |
| **Truck** | GH₵80.00 | 5 km | GH₵8.00 | GH₵80.00 | GH₵300.00 |

### Default Global Settings (`PlatformSettings`)
- `serviceFee`: **GH₵2.00**
- `riderCommissionPercent`: **80%** of `deliveryFee`
- `capDistanceKm`: **50 km**
- `surgeEnabled`: **false**
- `surgeMultiplier`: **1.5×**
- `peakHours`: **`07:00-09:00,17:00-19:00`** (`Africa/Accra`)

---

## 3. Worked Examples

| Scenario | Calculation | Customer Total | Rider Payout (80%) | Platform Take |
| :--- | :--- | :---: | :---: | :---: |
| **Short bike trip (2 km)** | Within 3 km base: `15 + 0 + 2` | **GH₵17.00** | GH₵12.00 | GH₵5.00 |
| **Standard bike trip (6.2 km)** | `15 + (3.2 × 2.50) = 23`, `+ 2` | **GH₵25.00** | GH₵18.40 | GH₵6.60 |
| **Long intra-city bike (30 km)** | `15 + (27 × 2.50) = 82.50` → capped at `60`, `+ 2` | **GH₵62.00** | GH₵48.00 | GH₵14.00 |
| **Peak-hour surge bike (6.2 km, 1.5×)** | `23 × 1.5 = 34.50`, `+ 2` | **GH₵36.50** | GH₵27.60 | GH₵8.90 |
| **Intercity car (244 km > 50 km)** | `25 + (241 × 3.50) = 868.50` (no cap), `+ 2` | **GH₵870.50** | GH₵694.80 | GH₵175.70 |

---

## 4. Distance Resolution Pipeline

`DeliveriesService.estimate()` resolves driving distance in order of accuracy:
1. **Google Maps Distance Matrix API** (when `GOOGLE_MAPS_SERVER_API_KEY` is configured in `swiftsend-backend/.env`).
2. **OSRM Public Driving Router** (`router.project-osrm.org/route/v1/driving/...`).
3. **Haversine Straight-Line × 1.25** (Ghana road-winding factor) or deterministic address fallback.

---

## 5. API Endpoints

| Method & Path | Auth | Purpose |
| :--- | :--- | :--- |
| `POST /api/deliveries/estimate` | Public | Returns distance, ETA, itemized fare breakdown, surge state, and cap flag |
| `GET /api/pricing/tariffs` | Public | Lists current `bike`, `car`, `van`, `truck` tariffs |
| `PATCH /api/admin/pricing/tariffs/:vehicleType` | Admin | Updates `baseFee`, `includedKm`, `perKmRate`, `minFee`, `maxFee` (validates `minFee <= maxFee`) |
| `GET /api/settings` | Public | Returns `PlatformSettings` including commission %, cap distance, and surge config |
| `PATCH /api/admin/settings` | Admin | Updates `serviceFee`, `riderCommissionPercent`, `capDistanceKm`, `surgeEnabled`, `surgeMultiplier`, `peakHours` |

---

## 6. Key Implementation Files

- **Pure Calculator & Service:** [`swiftsend-backend/src/modules/pricing/pricing.service.ts`](swiftsend-backend/src/modules/pricing/pricing.service.ts)
- **Pricing Controller & DTO:** [`swiftsend-backend/src/modules/pricing/pricing.controller.ts`](swiftsend-backend/src/modules/pricing/pricing.controller.ts), [`update-tariff.dto.ts`](swiftsend-backend/src/modules/pricing/dto/update-tariff.dto.ts)
- **Pricing Unit Tests:** [`swiftsend-backend/src/modules/pricing/pricing.service.spec.ts`](swiftsend-backend/src/modules/pricing/pricing.service.spec.ts)
- **Delivery Estimate & Snapshot:** [`swiftsend-backend/src/modules/deliveries/deliveries.service.ts`](swiftsend-backend/src/modules/deliveries/deliveries.service.ts)
- **Rider Payout Resolution:** [`swiftsend-backend/src/modules/rider/rider.service.ts`](swiftsend-backend/src/modules/rider/rider.service.ts)
- **Customer Estimate Breakdown UI:** [`swiftsend-frontend/src/pages/customer/PriceEstimatePage.tsx`](swiftsend-frontend/src/pages/customer/PriceEstimatePage.tsx)
- **Admin Tariffs & Surge UI:** [`swiftsend-frontend/src/pages/admin/AdminSettingsPage.tsx`](swiftsend-frontend/src/pages/admin/AdminSettingsPage.tsx)

