import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TextField } from "@/components/TextField";
import { Button } from "@/components/Button";
import { BiometricLoginButton } from "@/components/Misc";
import { AuthDesktopShell } from "@/components/AuthDesktopShell";
import { isEmailOrPhone, isRequired } from "@/utils/validators";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import * as api from "@/services/mockApi";

export const LoginPage: React.FC = () => {
  const { signIn } = useAuth();
  const { toast } = useUI();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (loading) return;
    const next: typeof errors = {};
    if (!isEmailOrPhone(identifier)) next.identifier = "Enter a valid email or phone number";
    if (!isRequired(password)) next.password = "Password is required";
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const result = await api.login(identifier, password);
      await signIn(result);
      navigate("/", { replace: true });
    } catch (e: any) {
      toast(e.message ?? "Login failed. Please check your details and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthDesktopShell>
      <section className="login-card" aria-labelledby="login-heading">
        <div className="login-brand">
          <span className="login-brand-mark">
            <img src="/logo-mark.png" alt="" />
          </span>
          <span className="login-brand-name">SwiftSend</span>
        </div>

        <div className="login-intro">
          <p className="login-eyebrow">SECURE ACCOUNT ACCESS</p>
          <h2 id="login-heading">Welcome back</h2>
          <p>Sign in to manage deliveries, track orders, and stay connected.</p>
        </div>

        <form
          className="login-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <TextField
            label="Email or phone number"
            placeholder="you@email.com or 024 812 5567"
            value={identifier}
            onChange={setIdentifier}
            error={errors.identifier}
            type="text"
            autoCapitalize="none"
          />
          <TextField
            label="Password"
            placeholder="••••••••"
            value={password}
            onChange={setPassword}
            error={errors.password}
            isPassword
          />
          <div className="login-forgot">
            <Link to="/forgot-password" className="link-text">
              Forgot password?
            </Link>
          </div>

          <div className="login-submit">
            <Button label="Log in" type="submit" loading={loading} />
          </div>
        </form>

        <div className="login-biometric">
          <BiometricLoginButton onSuccess={submit} />
        </div>

        <p className="login-register">
          New to SwiftSend?{" "}
          <Link to="/register" className="link-text">
            Create an account
          </Link>
        </p>
      </section>
    </AuthDesktopShell>
  );
};
