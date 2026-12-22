import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { GoogleButton } from "../../components/GoogleButton";
import { Loader } from "../../components/Loader";
import { Tilt as Tilt3D } from "../../components/Tilt";
import { ApiError } from "../../api/client";

export function Login() {
  const { email, loading, login } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/admin";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading) return <Loader />;
  if (email) return <Navigate to={from} replace />;

  const onCredential = async (credential: string) => {
    setBusy(true);
    setError("");
    try { await login(credential); nav(from, { replace: true }); }
    catch (e) {
      setError(e instanceof ApiError && e.status === 403
        ? "This Google account is not authorised as an admin."
        : (e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <section className="section login">
      <Tilt3D>
        <div className="panel login-card">
          <p className="eyebrow">Restricted area</p>
          <h1 className="gold-text">Admin sign in</h1>
          <p className="hint">Sign in with an authorised Google account to manage events.</p>
          <GoogleButton onCredential={onCredential} />
          {busy && <p className="hint">Signing in…</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
      </Tilt3D>
    </section>
  );
}
