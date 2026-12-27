import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TopBar } from "@/components/TopBar";
import { TextField } from "@/components/TextField";
import { Button } from "@/components/Button";
import { DocumentUploadRow } from "@/components/DocumentUploadRow";
import { FaceCapture } from "@/components/FaceCapture";
import { AuthDesktopShell } from "@/components/AuthDesktopShell";
import { checkPassword, isEmail, isPhone, isRequired } from "@/utils/validators";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";
import { RiderDocument } from "@/types";
import { POLICY_DOCUMENTS, createPolicyAcceptance, recordPolicyAcceptances } from "@/services/policy";
import { PolicyModal } from "@/components/PolicyModal";
import { Icon, IconName } from "@/components/Icon";

type Role = "customer" | "rider";

const vehicles: { key: "bike" | "car" | "van" | "truck"; label: string; icon: IconName }[] = [
  { key: "bike", label: "Bike", icon: "bike" },
  { key: "car", label: "Car", icon: "car" },
  { key: "van", label: "Van", icon: "van" },
  { key: "truck", label: "Truck", icon: "truck" },
];

export const RegisterPage: React.FC = () => {
  const { signInCustomer, signInRider } = useAuth();
  const { toast } = useUI();
  const navigate = useNavigate();

  const [role, setRole] = useState<Role>("customer");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [vehicleType, setVehicleType] = useState<"bike" | "car" | "van" | "truck">("bike");
  const [plateNumber, setPlateNumber] = useState("");
  const [documents, setDocuments] = useState<RiderDocument[]>(api.emptyDocumentSet());
  const [facePhotoUri, setFacePhotoUri] = useState<string | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [agreedPolicy, setAgreedPolicy] = useState(false);
  const [agreedPrivacy, setAgreedPrivacy] = useState(false);
  const [policyModal, setPolicyModal] = useState<"customer" | "rider" | "privacy" | null>(null);

  const setDocumentUri = (kind: RiderDocument["kind"], uri: string) => {
    const expiresAt = new Date();
    expiresAt.setFullYear(expiresAt.getFullYear() + 1);
    setDocuments((prev) =>
      prev.map((d) => (d.kind === kind ? { ...d, uri, uploadedAt: new Date().toISOString(), expiresAt: expiresAt.toISOString() } : d))
    );
  };

  const submit = async () => {
    const next: Record<string, string> = {};
    if (!isRequired(fullName)) next.fullName = "Full name is required";
    if (!isPhone(phone)) next.phone = "Enter a valid Ghanaian phone number";
    if (!isEmail(email)) next.email = "Enter a valid email address";
    const pw = checkPassword(password);
    if (!pw.valid) next.password = `Password needs: ${pw.messages.join(", ")}`;
    if (!isRequired(confirmPassword)) next.confirmPassword = "Confirm your password";
    else if (password !== confirmPassword) next.confirmPassword = "Passwords do not match";
    if (role === "rider" && !isRequired(plateNumber)) next.plateNumber = "Plate number is required";
    if (!agreedPolicy) next.policy = "You must accept the terms and delivery policy";
    if (!agreedPrivacy) next.privacy = "You must accept the privacy policy";
    setErrors(next);

    if (role === "rider") {
      if (!facePhotoUri) {
        toast("Please capture a selfie for identity verification.");
        return;
      }
      const missing = documents.filter((d) => d.required && !d.uri);
      if (missing.length) {
        toast(`Please upload: ${missing.map((d) => d.label).join(", ")}`);
        return;
      }
    }
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const rolePolicy = POLICY_DOCUMENTS[role];
      const policyAcceptances = [
        createPolicyAcceptance(rolePolicy),
        createPolicyAcceptance(POLICY_DOCUMENTS.privacy),
      ];
      if (role === "customer") {
        const user = await api.customerRegister({ fullName, phone, email, password, policyAcceptances });
        recordPolicyAcceptances(user.id, policyAcceptances);
        await signInCustomer(user);
      } else {
        const user = await api.riderRegister({ fullName, phone, email, password, vehicleType, plateNumber, documents, facePhotoUri: facePhotoUri!, policyAcceptances });
        recordPolicyAcceptances(user.id, policyAcceptances);
        await signInRider(user);
      }
      navigate("/", { replace: true });
    } catch (e: any) {
      toast(e.message ?? "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthDesktopShell>
      <TopBar title="Create account" />

      <p style={{ margin: "6px 22px 8px", fontWeight: 600, fontSize: 12, color: "var(--ink-soft)" }}>I'm registering as a</p>
      <div className="role-row">
        <button type="button" className={`role-card ${role === "customer" ? "selected" : ""}`} onClick={() => setRole("customer")}>
          <div className="emoji"><Icon name="package" size={26} color={role === "customer" ? "var(--green-dark)" : "var(--ink-soft)"} /></div>
          <div className="title">Customer</div>
          <div className="sub">Request &amp; track deliveries</div>
        </button>
        <button type="button" className={`role-card ${role === "rider" ? "selected" : ""}`} onClick={() => setRole("rider")}>
          <div className="emoji"><Icon name="bike" size={26} color={role === "rider" ? "var(--green-dark)" : "var(--ink-soft)"} /></div>
          <div className="title">Rider</div>
          <div className="sub">Accept jobs &amp; earn</div>
        </button>
      </div>

      <TextField label="Full name" value={fullName} onChange={setFullName} error={errors.fullName} />
      <TextField label="Phone number" value={phone} onChange={setPhone} error={errors.phone} type="tel" />
      <TextField label="Email" value={email} onChange={setEmail} error={errors.email} type="email" />
      <TextField label="Password" value={password} onChange={setPassword} error={errors.password} isPassword />
      <TextField
        label="Confirm password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        error={errors.confirmPassword}
        isPassword
      />

      {role === "rider" && (
        <>
          <p style={{ margin: "6px 22px 8px", fontWeight: 600, fontSize: 12, color: "var(--ink-soft)" }}>Vehicle type</p>
          <div className="chip-row">
            {vehicles.map((v) => (
              <button
                key={v.key}
                type="button"
                className={`chip ${vehicleType === v.key ? "selected" : ""}`}
                onClick={() => setVehicleType(v.key)}
                style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
              >
                <Icon name={v.icon} size={15} /> {v.label}
              </button>
            ))}
          </div>

          <TextField label="Plate number" value={plateNumber} onChange={setPlateNumber} error={errors.plateNumber} />

          <p style={{ margin: "6px 22px 4px", fontWeight: 600, fontSize: 12, color: "var(--ink-soft)" }}>Face verification</p>
          <p style={{ margin: "0 22px 12px", fontSize: 11.5, color: "var(--ink-soft)", lineHeight: 1.5 }}>
            Take a clear, well-lit selfie.
            This is compared against your ID photo to confirm it's really you.
          </p>
          <FaceCapture value={facePhotoUri} onChange={(uri) => setFacePhotoUri(uri || null)} />

          <p style={{ margin: "6px 22px 4px", fontWeight: 600, fontSize: 12, color: "var(--ink-soft)" }}>Verification documents</p>
          <p style={{ margin: "0 22px 12px", fontSize: 11.5, color: "var(--ink-soft)", lineHeight: 1.5 }}>
            Upload clear photos of the front and back of your national ID, your driving license, vehicle
            insurance and any other supporting document.
          </p>
          {documents.map((d) => (
            <DocumentUploadRow key={d.kind} document={d} onChange={(uri) => setDocumentUri(d.kind, uri)} />
          ))}
        </>
      )}

      <div style={{ padding: "12px 22px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <label style={{ display: "flex", alignItems: "flex-start", gap: 9, fontSize: 12, lineHeight: 1.45 }}>
          <input id="policy-agreement" name="policyAgreement" type="checkbox" checked={agreedPolicy} onChange={(event) => setAgreedPolicy(event.target.checked)} style={{ marginTop: 3 }} />
          <span>
            I agree to the{" "}
            <button type="button" className="link-text" style={{ background: "none", border: "none", padding: 0, fontSize: "inherit" }} onClick={() => setPolicyModal(role)}>
              {role === "rider" ? "Rider Terms & Operating Policy" : "Customer Terms & Delivery Policy"}
            </button>
            .
          </span>
        </label>
        {errors.policy && <span style={{ color: "var(--danger)", fontSize: 11 }}>{errors.policy}</span>}
        <label style={{ display: "flex", alignItems: "flex-start", gap: 9, fontSize: 12, lineHeight: 1.45 }}>
          <input id="privacy-agreement" name="privacyAgreement" type="checkbox" checked={agreedPrivacy} onChange={(event) => setAgreedPrivacy(event.target.checked)} style={{ marginTop: 3 }} />
          <span>
            I agree to the{" "}
            <button type="button" className="link-text" style={{ background: "none", border: "none", padding: 0, fontSize: "inherit" }} onClick={() => setPolicyModal("privacy")}>
              Privacy Policy
            </button>
            .
          </span>
        </label>
        {errors.privacy && <span style={{ color: "var(--danger)", fontSize: 11 }}>{errors.privacy}</span>}
      </div>

      <div style={{ padding: "10px 22px 0" }}>
        <Button label={role === "customer" ? "Create account" : "Submit for review"} onClick={submit} loading={loading} />
      </div>
      <PolicyModal document={policyModal ? POLICY_DOCUMENTS[policyModal] : null} onClose={() => setPolicyModal(null)} />
    </AuthDesktopShell>
  );
};
