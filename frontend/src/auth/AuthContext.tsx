import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api/client";

interface AuthState {
  email: string | null;
  loading: boolean;
  login: (credential: string) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.me().then((r) => setEmail(r.email)).catch(() => setEmail(null)).finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (credential: string) => {
    setEmail((await api.googleLogin(credential)).email);
  }, []);
  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    setEmail(null);
  }, []);

  const value = useMemo(() => ({ email, loading, login, logout }), [email, loading, login, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
