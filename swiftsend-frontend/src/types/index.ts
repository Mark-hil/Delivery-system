export type UserRole = "customer" | "rider" | "admin";

export interface PolicyAcceptance {
  documentId: "customer-policy" | "rider-policy" | "privacy";
  title: string;
  version: string;
  acceptedAt: string;
  userAgent: string;
}

export interface CustomerUser {
  id: string;
  role: "customer";
  fullName: string;
  phone: string;
  email: string;
  avatarInitials: string;
  profilePhotoUrl?: string | null;
  policyAcceptances?: PolicyAcceptance[];
}

export type DocumentKind =
  | "idFront"
  | "idBack"
  | "drivingLicense"
  | "insurance"
  | "others";

export interface RiderDocument {
  kind: DocumentKind;
  label: string;
  required: boolean;
  uri: string | null;
  uploadedAt: string | null;
  expiresAt: string | null; // ISO date; null = does not expire (e.g. "others")
}

export interface RiderUser {
  id: string;
  role: "rider";
  fullName: string;
  phone: string;
  email: string;
  vehicleType: "bike" | "car" | "van" | "truck";
  plateNumber: string;
  rating: number;
  trips: number;
  isOnline: boolean;
  documents: RiderDocument[];
  profilePhotoUrl?: string | null;
  /** Live selfie captured during registration, for identity verification against
   * the uploaded ID — distinct from the ID documents themselves. Null until captured. */
  facePhotoUri: string | null;
  policyAcceptances?: PolicyAcceptance[];
}

export interface AdminUser {
  id: string;
  role: "admin";
  fullName: string;
  email: string;
  profilePhotoUrl?: string | null;
}

export type AppUser = CustomerUser | RiderUser | AdminUser;

export type DeliveryStatus =
  | "pending"
  | "searching"
  | "accepted"
  | "arriving"
  | "pickedUp"
  | "inTransit"
  | "delivered"
  | "cancelled";

export interface DeliveryRequest {
  id: string;
  trackingNumber?: string;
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
  deliveryType: "immediate" | "scheduled";
  scheduledAt?: string;
  vehicleType: "bike" | "car" | "van" | "truck";
  distanceKm: number;
  etaMinutes: number;
  baseFee: number;
  distanceFee: number;
  serviceFee: number;
  promoCode?: string;
  discountAmount?: number;
  originalTotalFee?: number;
  totalFee: number;
  status: DeliveryStatus;
  riderId?: string;
  riderName?: string;
  riderPhone?: string;
  riderPlate?: string;
  riderVehicle?: "bike" | "car" | "van" | "truck";
  riderRating?: number;
  riderLat?: number;
  riderLng?: number;
  deliveryOtp?: string;
  createdAt: string;
}

export interface OtpChallenge {
  destination: string; // phone or email
  purpose: "login" | "register" | "resetPassword" | "riderRegister";
  code: string; // mock — in a real backend this is never sent to the client
}
