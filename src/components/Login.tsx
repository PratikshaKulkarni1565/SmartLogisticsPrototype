import { FormEvent, useState } from "react";
import { api } from "../api";
import type { User } from "../types";
import { Alert, ASSETS, Brand, Button } from "./UI";

export default function Login({ onSuccess }: { onSuccess: (user: User) => void }) {
  const [email, setEmail] = useState("neha.kapoor@smartlogistics.demo");
  const [password, setPassword] = useState("smartlogistics");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("Email or password doesn’t match");

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("neha.kapoor@smartlogistics.demo");
  const [resetCode, setResetCode] = useState("");
  const [generatedCode, setGeneratedCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetMessage, setResetMessage] = useState<{ tone: "info" | "success" | "error"; text: string } | null>(
    null,
  );
  const [resetBusy, setResetBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setErrorMsg("Please enter both your work email and password.");
      setStatus("error");
      return;
    }
    setStatus("loading");
    try {
      const user = await api.login(email.trim(), password, rememberMe);
      onSuccess(user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Email or password doesn’t match");
      setStatus("error");
    }
  };

  const requestResetCode = async () => {
    setResetBusy(true);
    setResetMessage(null);
    try {
      const res = await api.forgotPassword(resetEmail.trim());
      setGeneratedCode(res.demoCode);
      setResetCode(res.demoCode);
      setResetMessage({
        tone: "info",
        text: `Verification code generated: ${res.demoCode}. Enter a new password below.`,
      });
    } catch (err) {
      setResetMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not send reset code.",
      });
    } finally {
      setResetBusy(false);
    }
  };

  const submitPasswordReset = async (event: FormEvent) => {
    event.preventDefault();
    setResetBusy(true);
    setResetMessage(null);
    try {
      const res = await api.resetPassword(resetEmail.trim(), resetCode.trim(), newPassword);
      setResetMessage({ tone: "success", text: res.message });
      setEmail(resetEmail.trim());
      setPassword(newPassword);
      setTimeout(() => {
        setForgotOpen(false);
        setGeneratedCode("");
        setNewPassword("");
      }, 900);
    } catch (err) {
      setResetMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to update password.",
      });
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <main className="login-page">
      <Brand />
      <div className="login-layout">
        <section className="login-copy">
          <span className="eyebrow">BENGALURU FLEET OPERATIONS</span>
          <h1>Keep every delivery moving.</h1>
          <p>
            Monitor vehicles, coordinate drivers, compare routes and keep customers informed from
            one calm operations workspace.
          </p>
          <div className="login-stat-grid">
            <div>
              <strong>18+</strong>
              <span>Managed fleet routes</span>
            </div>
            <div>
              <strong>94.2%</strong>
              <span>On-time rate</span>
            </div>
          </div>
        </section>

        {forgotOpen ? (
          <form className="card login-card" onSubmit={submitPasswordReset}>
            <div>
              <h2>Reset workspace password</h2>
              <p className="muted">Verify your fleet manager email to set a new password.</p>
            </div>
            <label>
              Work email *
              <input
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                type="email"
                required
              />
            </label>
            {!generatedCode ? (
              <Button onClick={requestResetCode} disabled={resetBusy}>
                {resetBusy ? "Generating code…" : "Send verification code"}
              </Button>
            ) : (
              <>
                <label>
                  Verification code *
                  <input
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    required
                  />
                </label>
                <label>
                  New password (min 6 chars) *
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                </label>
                <Button type="submit" disabled={resetBusy}>
                  {resetBusy ? "Updating…" : "Update password"}
                </Button>
              </>
            )}
            {resetMessage && (
              <Alert tone={resetMessage.tone} title={resetMessage.text} />
            )}
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setForgotOpen(false);
                setResetMessage(null);
              }}
            >
              ← Back to Sign In
            </button>
          </form>
        ) : (
          <form className="card login-card" onSubmit={submit}>
            <div>
              <h2>Welcome back</h2>
              <p className="muted">Sign in to your fleet manager workspace.</p>
            </div>
            <label>
              Work email *
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                autoComplete="email"
              />
            </label>
            <label>
              Password *
              <div className="password-wrap">
                <input
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  aria-label="Show or hide password"
                  onClick={() => setShowPassword((value) => !value)}
                >
                  <img src={`${ASSETS}/c30a45c75acd45ae.svg`} alt="" />
                </button>
              </div>
            </label>
            {status === "error" && (
              <Alert tone="error" title={errorMsg}>
                Check your details and try again.
              </Alert>
            )}
            <div className="login-options">
              <label className="check">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />{" "}
                Remember me
              </label>
              <button
                type="button"
                className="link-button"
                onClick={() => setForgotOpen(true)}
              >
                Forgot password?
              </button>
            </div>
            <Button type="submit" disabled={status === "loading"}>
              {status === "loading" ? "Signing in…" : "Sign In"}
            </Button>
            <p className="hint">
              Demo credentials prefilled (`neha.kapoor@smartlogistics.demo` / `smartlogistics`).
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
