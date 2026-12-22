import { PolicyAcceptance } from "@/types";

export type PolicyRole = "customer" | "rider";

export interface PolicyDocument {
  id: "customer-policy" | "rider-policy" | "privacy";
  title: string;
  version: string;
  effectiveDate: string;
  sections: { heading: string; text: string }[];
}

export const POLICY_DOCUMENTS: Record<PolicyRole | "privacy", PolicyDocument> = {
  customer: {
    id: "customer-policy",
    title: "Customer Terms & Delivery Policy",
    version: "1.0",
    effectiveDate: "22 December 2026",
    sections: [
      { heading: "Using SwiftSend", text: "Customers must provide accurate pickup and destination details, remain reachable during the delivery, and use the platform lawfully." },
      { heading: "Packages and prohibited items", text: "Do not request transport of illegal goods, hazardous materials, weapons, or items prohibited by Ghanaian law. Packages must be safe to transport and accurately described." },
      { heading: "Payments and cancellations", text: "Delivery fees are shown before confirmation. Cancellation and refund terms apply as displayed in the app; misuse or repeated cancellations may affect account access." },
      { heading: "Safety and liability", text: "Customers must hand over packages to assigned riders only and report loss, damage, or unsafe conduct promptly. SwiftSend may suspend accounts to protect users and investigate incidents." },
    ],
  },
  rider: {
    id: "rider-policy",
    title: "Rider Terms & Operating Policy",
    version: "1.0",
    effectiveDate: "22 December 2026",
    sections: [
      { heading: "Eligibility and conduct", text: "Riders must hold valid required documents, operate safely, follow traffic laws, and treat customers and the public professionally." },
      { heading: "Delivery duties", text: "Verify pickup and delivery details, use the in-app delivery flow, obtain required proof of delivery, and never open or misuse customer packages." },
      { heading: "Earnings and commissions", text: "Displayed fares, commissions, fees, and withdrawal rules apply. Riders must not create fraudulent trips or manipulate the platform." },
      { heading: "Safety and account status", text: "Expired documents or safety concerns may pause access. SwiftSend may investigate reports and suspend or remove riders where required." },
    ],
  },
  privacy: {
    id: "privacy",
    title: "Privacy Policy",
    version: "1.0",
    effectiveDate: "22 December 2026",
    sections: [
      { heading: "Data we process", text: "SwiftSend may process account details, contact information, delivery information, device data, documents, photos, location information, payment references, and support records." },
      { heading: "How data is used", text: "Data is used to provide and secure deliveries, verify users, calculate fees, process payments, support disputes, meet legal obligations, and improve the service." },
      { heading: "Sharing", text: "Relevant details may be shared with riders or customers to complete a booking, with payment providers, and with authorities or advisers where required by law or safety needs." },
      { heading: "Retention and choices", text: "Records are retained for operational, legal, and audit purposes. Users may request access, correction, or deletion where applicable by contacting SwiftSend support." },
    ],
  },
};

const ACCEPTANCE_KEY = "swiftsend:policyAcceptances";

function acceptanceMap(): Record<string, PolicyAcceptance[]> {
  try {
    const raw = localStorage.getItem(ACCEPTANCE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function recordPolicyAcceptances(userId: string, acceptances: PolicyAcceptance[]): void {
  const map = acceptanceMap();
  map[userId] = acceptances;
  try {
    localStorage.setItem(ACCEPTANCE_KEY, JSON.stringify(map));
  } catch {
    // The app can continue when browser storage is unavailable.
  }
}

export function getPolicyAcceptances(userId: string): PolicyAcceptance[] {
  return acceptanceMap()[userId] ?? [];
}

export function createPolicyAcceptance(document: PolicyDocument): PolicyAcceptance {
  return {
    documentId: document.id,
    title: document.title,
    version: document.version,
    acceptedAt: new Date().toISOString(),
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "Unknown",
  };
}
