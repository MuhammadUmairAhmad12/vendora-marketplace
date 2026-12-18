import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import { Field, ImageInput, Modal, Spinner, Empty, act } from "../../components/ui";
import SupportCenter from "../../components/SupportCenter";
import api from "../../services/api";

const blank = { label: "Home", fullName: "", phone: "", street: "", city: "", province: "", postalCode: "", isDefault: false };

export function Account() {
  const { user, setUser } = useAuth();
  const [tab, setTab] = useState("profile");
  const [p, setP] = useState({ name: user.name, phone: user.phone || "", avatar: user.avatar || "" });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const { data: addrs, loading, reload } = useFetch("/addresses");
  const [edit, setEdit] = useState(null);

  const saveProfile = async (e) => { e.preventDefault(); await act(api.put("/auth/profile", p), "Profile updated", (r) => setUser({ ...user, ...r.data.data })); };
  const savePw = async (e) => { e.preventDefault(); await act(api.put("/auth/password", pw), "Password changed", () => setPw({ currentPassword: "", newPassword: "" })); };
  const saveAddr = async (e) => { e.preventDefault(); await act(edit._id ? api.put(`/addresses/${edit._id}`, edit) : api.post("/addresses", edit), "Address saved", () => { setEdit(null); reload(); }); };
  const T = (k, l) => <button onClick={() => setTab(k)} className={`px-4 py-2 text-sm rounded-lg ${tab === k ? "bg-brand text-white" : "bg-white border"}`}>{l}</button>;
  const A = (k, l) => <Field label={l}><input required={["fullName", "phone", "street", "city"].includes(k)} className="input" value={edit[k] || ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></Field>;

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-xl font-bold mb-4">My account</h1>
      <div className="flex gap-2 mb-4">{T("profile", "Profile")}{user.role === "customer" && T("addresses", "Addresses")}{T("password", "Password")}</div>
      {tab === "profile" && <form onSubmit={saveProfile} className="card space-y-3"><p className="text-sm text-gray-500">{user.email}</p>
        <Field label="Profile image"><ImageInput value={p.avatar} onChange={(v) => setP({ ...p, avatar: v })} /></Field>
        <Field label="Name"><input required className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
        <Field label="Phone"><input className="input" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></Field><button className="btn">Save profile</button></form>}
      {tab === "password" && <form onSubmit={savePw} className="card space-y-3">
        <Field label="Current password"><input required type="password" className="input" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
        <Field label="New password (min 6 characters)"><input required type="password" minLength={6} className="input" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field><button className="btn">Change password</button></form>}
      {tab === "addresses" && <div className="space-y-3"><button className="btn" onClick={() => setEdit(blank)}>Add address</button>
        {loading ? <Spinner /> : !addrs?.length ? <Empty text="No saved addresses" /> : addrs.map((a) => (
          <div key={a._id} className="card flex justify-between items-start text-sm"><div><b>{a.label}</b> {a.isDefault && <span className="text-xs text-green-600">Default</span>}<br />{a.fullName}, {a.phone}<br />{a.street}, {a.city}</div>
            <div className="flex gap-2"><button className="btn-outline" onClick={() => setEdit(a)}>Edit</button><button className="btn-outline text-red-600" onClick={() => act(api.delete(`/addresses/${a._id}`), "Deleted", reload)}>Delete</button></div></div>))}</div>}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?._id ? "Edit address" : "New address"}>
        {edit && <form onSubmit={saveAddr} className="space-y-3">{A("label", "Label")}{A("fullName", "Full name")}{A("phone", "Phone")}{A("street", "Street address")}{A("city", "City")}{A("province", "Province")}{A("postalCode", "Postal code")}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!edit.isDefault} onChange={(e) => setEdit({ ...edit, isDefault: e.target.checked })} />Default address</label><button className="btn">Save</button></form>}
      </Modal>
    </div>
  );
}

export function Support() { return <div className="max-w-3xl mx-auto"><SupportCenter /></div>; }
