import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TextField } from "@/components/TextField";
import { Button } from "@/components/Button";
import { BiometricLoginButton } from "@/components/Misc";
import { AuthDesktopShell } from "@/components/AuthDesktopShell";
import { Icon } from "@/components/Icon";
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
      <div className="login-mobile-shell">
        <header className="login-mobile-hero" aria-hidden="true">
          <div className="login-mobile-hero-top">
            <div className="login-mobile-brand-pill">
              <span className="login-mobile-logo-wrap">
                <img src="/logo-mark.png" alt="SwiftSend" />
              </span>
              <span className="login-mobile-brand-text">SwiftSend</span>
            </div>
            <span className="login-mobile-region-pill">GHANA EXPRESS</span>
          </div>

          <div className="login-mobile-hero-copy">
            <h1>Your Goods. Our Priority.</h1>
            <p>Request a rider in seconds, track live on the map, and pay securely.</p>
          </div>

          <div className="login-mobile-highlights">
            <span><Icon name="location" size={13} color="#dff3e7" /> Live GPS</span>
            <span><Icon name="bolt" size={13} color="#dff3e7" /> Fast Match</span>
            <span><Icon name="lock" size={13} color="#dff3e7" /> OTP Verified</span>
          </div>
        </header>

        <section className="login-card" aria-labelledby="login-heading">
          <div className="login-brand">
            <span className="login-brand-mark">
              <img src="/logo-mark.png" alt="" />
            </span>
            <span className="login-brand-name">SwiftSend</span>
          </div>

          <div className="login-intro">
            <div className="login-intro-top">
              <p className="login-eyebrow">SECURE ACCOUNT ACCESS</p>
              <span className="login-role-pill">Customer · Rider · Admin</span>
            </div>
            <h2 id="login-heading">Welcome back</h2>
            <p>Sign in with your email or phone number to continue.</p>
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

        <div className="login-mobile-trust">
          <Icon name="shield" size={13} color="var(--green-dark)" />
          <span>Encrypted sign-in · Protected by SwiftSend</span>
        </div>
      </div>
    </AuthDesktopShell>
  );
};
