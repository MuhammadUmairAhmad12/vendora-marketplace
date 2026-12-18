import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { Field, toast } from "../../components/ui";
import api, { errMsg } from "../../services/api";

const home = (u, from) => (u.role === "admin" ? "/admin" : u.role === "seller" ? "/seller" : from || "/");

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const from = useLocation().state?.from;
  const [f, setF] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const u = await login(f.email, f.password); toast(`Welcome back, ${u.name.split(" ")[0]}`); nav(home(u, from), { replace: true }); }
    catch (err) { toast(errMsg(err), "error"); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-3 mt-6">
      <h1 className="text-xl font-bold">Login to VENDORA</h1>
      <Field label="Email"><input required type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Password"><input required type="password" className="input" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      <button disabled={busy} className="btn w-full">{busy ? "Signing in..." : "Login"}</button>
      <div className="flex justify-between text-sm"><Link to="/forgot" className="text-brand">Forgot password?</Link><Link to="/register" className="text-brand">Create account</Link></div>
    </form>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ role: "customer", name: "", email: "", phone: "", password: "", businessName: "" });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const u = await register(f); toast(u.role === "seller" ? "Account created. Complete your shop verification while waiting for admin approval." : "Account created"); nav(home(u), { replace: true }); }
    catch (err) { toast(errMsg(err), "error"); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-3 mt-6">
      <h1 className="text-xl font-bold">Create your account</h1>
      <div className="flex gap-2">{["customer", "seller"].map((r) => <button type="button" key={r} onClick={() => setF({ ...f, role: r })} className={`flex-1 py-2 rounded-lg text-sm border ${f.role === r ? "bg-brand text-white border-brand" : "bg-white"}`}>{r === "customer" ? "I want to shop" : "I want to sell"}</button>)}</div>
      <Field label="Full name"><input required className="input" value={f.name} onChange={set("name")} /></Field>
      {f.role === "seller" && <Field label="Business / shop name"><input required className="input" value={f.businessName} onChange={set("businessName")} /></Field>}
      <Field label="Email"><input required type="email" className="input" value={f.email} onChange={set("email")} /></Field>
      <Field label="Phone"><input className="input" value={f.phone} onChange={set("phone")} /></Field>
      <Field label="Password (min 6 characters)"><input required minLength={6} type="password" className="input" value={f.password} onChange={set("password")} /></Field>
      <button disabled={busy} className="btn w-full">{busy ? "Creating..." : "Register"}</button>
      <p className="text-sm text-center">Already registered? <Link to="/login" className="text-brand">Login</Link></p>
    </form>
  );
}

export function Forgot() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const submit = async (e) => { e.preventDefault(); try { setMsg((await api.post("/auth/forgot-password", { email })).data.data.message); } catch (err) { toast(errMsg(err), "error"); } };
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-3 mt-6"><h1 className="text-xl font-bold">Forgot password</h1>
      <Field label="Your email"><input required type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <button className="btn w-full">Send reset link</button>{msg && <p className="text-sm text-green-700">{msg}</p>}</form>
  );
}

export function Reset() {
  const { token } = useParams();
  const nav = useNavigate();
  const [password, setPassword] = useState("");
  const submit = async (e) => { e.preventDefault(); try { await api.post(`/auth/reset-password/${token}`, { password }); toast("Password updated"); nav("/login"); } catch (err) { toast(errMsg(err), "error"); } };
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-3 mt-6"><h1 className="text-xl font-bold">Set a new password</h1>
      <Field label="New password"><input required minLength={6} type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></Field><button className="btn w-full">Update password</button></form>
  );
}
