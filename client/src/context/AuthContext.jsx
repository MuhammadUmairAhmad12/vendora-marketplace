import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [seller, setSeller] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem("vendora_token"));

  const refresh = async () => {
    try {
      const r = await api.get("/auth/me");
      setUser(r.data.data.user); setSeller(r.data.data.seller || null);
    } catch { localStorage.removeItem("vendora_token"); setUser(null); setSeller(null); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (localStorage.getItem("vendora_token")) refresh(); }, []);

  const authenticate = (d) => { localStorage.setItem("vendora_token", d.token); setUser(d.user); setSeller(d.seller || null); return d.user; };
  const login = async (email, password) => authenticate((await api.post("/auth/login", { email, password })).data.data);
  const register = async (payload) => authenticate((await api.post("/auth/register", payload)).data.data);
  const logout = () => { localStorage.removeItem("vendora_token"); setUser(null); setSeller(null); };

  return <AuthContext.Provider value={{ user, seller, loading, login, register, logout, refresh, setUser }}>{children}</AuthContext.Provider>;
}
