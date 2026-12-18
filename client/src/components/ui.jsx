import { useEffect, useState } from "react";
import { X, Star, Loader2, Upload } from "lucide-react";
import api, { errMsg } from "../services/api";
import { STATUS_STYLE, label } from "../utils/format";

export const toast = (msg, type = "ok") => window.dispatchEvent(new CustomEvent("vendora-toast", { detail: { msg, type, id: Date.now() + Math.random() } }));
export const act = async (promise, okMsg, after) => {
  try { const r = await promise; if (okMsg) toast(okMsg); if (after) await after(r); return r; }
  catch (e) { toast(errMsg(e), "error"); }
};

export function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const h = (e) => { setItems((i) => [...i, e.detail]); setTimeout(() => setItems((i) => i.filter((x) => x.id !== e.detail.id)), 3500); };
    window.addEventListener("vendora-toast", h);
    return () => window.removeEventListener("vendora-toast", h);
  }, []);
  return <div className="fixed top-4 right-4 z-[100] space-y-2">{items.map((t) => <div key={t.id} className={`px-4 py-2 rounded-lg shadow-lg text-sm text-white ${t.type === "error" ? "bg-red-600" : "bg-charcoal"}`}>{t.msg}</div>)}</div>;
}
export const Spinner = () => <div className="flex justify-center py-10"><Loader2 className="animate-spin text-brand" /></div>;
export const Badge = ({ status }) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${STATUS_STYLE[status] || "bg-gray-100 text-gray-700"}`}>{label(status)}</span>;
export const Field = ({ label: l, children }) => <label className="block text-sm"><span className="text-gray-600">{l}</span>{children}</label>;
export const Empty = ({ text = "Nothing here yet" }) => <div className="card text-center text-gray-500 py-10">{text}</div>;
export const ErrorBox = ({ error }) => error ? <div className="card border-red-200 bg-red-50 text-red-700 text-sm">{error}</div> : null;

export const Stars = ({ value = 0, count }) => (
  <span className="inline-flex items-center gap-1 text-sm">
    <span className="inline-flex">{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={14} className={i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-gray-300"} />)}</span>
    {count != null && <span className="text-gray-500 text-xs">({count})</span>}
  </span>
);

export const Stat = ({ title, value, sub, tone = "" }) => (
  <div className="card"><p className="text-xs text-gray-500">{title}</p><p className={`text-2xl font-bold mt-1 ${tone}`}>{value}</p>{sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}</div>
);

export function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.pages <= 1) return null;
  const { page, pages } = pagination;
  return (
    <div className="flex items-center justify-center gap-3 mt-6">
      <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="btn-outline">Prev</button>
      <span className="text-sm">Page {page} of {pages}</span>
      <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="btn-outline">Next</button>
    </div>
  );
}

export const Modal = ({ open, onClose, title, children, wide }) => !open ? null : (
  <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center overflow-y-auto p-4" onClick={onClose}>
    <div className={`bg-white rounded-xl w-full ${wide ? "max-w-3xl" : "max-w-lg"} my-8`} onClick={(e) => e.stopPropagation()}>
      <div className="flex justify-between items-center p-4 border-b"><h3 className="font-semibold">{title}</h3><button onClick={onClose}><X size={18} /></button></div>
      <div className="p-4">{children}</div>
    </div>
  </div>
);

export const DataTable = ({ columns, rows, empty = "No records found" }) => (
  <div className="card overflow-x-auto p-0">
    <table className="w-full text-sm">
      <thead className="bg-gray-50 text-left text-gray-600"><tr>{columns.map((c) => <th key={c.h} className="px-4 py-3 font-medium whitespace-nowrap">{c.h}</th>)}</tr></thead>
      <tbody>
        {rows?.length ? rows.map((r, i) => <tr key={r._id || i} className="border-t">{columns.map((c) => <td key={c.h} className="px-4 py-3 align-top">{c.r(r)}</td>)}</tr>)
          : <tr><td colSpan={columns.length} className="px-4 py-8 text-center text-gray-500">{empty}</td></tr>}
      </tbody>
    </table>
  </div>
);

export function ImageInput({ value, onChange, multiple }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const list = multiple ? value || [] : value ? [value] : [];
  const push = (urls) => onChange(multiple ? [...list, ...urls] : urls[0] || value || "");
  const onFiles = async (e) => {
    setBusy(true);
    const urls = [];
    for (const f of e.target.files) {
      const fd = new FormData(); fd.append("image", f);
      try { urls.push((await api.post("/upload", fd)).data.data.url); } catch (err) { toast(errMsg(err), "error"); }
    }
    setBusy(false); e.target.value = "";
    if (urls.length) push(urls);
  };
  return (
    <div className="mt-1">
      <div className="flex flex-wrap gap-2 mb-2">
        {list.map((u, i) => (
          <div key={i} className="relative">
            <img src={u} className="w-16 h-16 object-cover rounded border" />
            <button type="button" onClick={() => onChange(multiple ? list.filter((_, x) => x !== i) : "")} className="absolute -top-1 -right-1 bg-red-600 text-white rounded-full w-4 h-4 text-[10px] leading-4">x</button>
          </div>
        ))}
      </div>
      <div className="flex gap-2 items-center">
        <label className="btn-outline cursor-pointer whitespace-nowrap"><Upload size={14} />{busy ? "Uploading..." : "Upload"}<input type="file" accept="image/*" multiple={multiple} hidden onChange={onFiles} /></label>
        <input className="input !mt-0" placeholder="or paste image URL" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="button" className="btn-outline" onClick={() => { if (url) { push([url]); setUrl(""); } }}>Add</button>
      </div>
    </div>
  );
}
