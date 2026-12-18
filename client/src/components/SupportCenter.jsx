import { useState } from "react";
import useFetch from "../hooks/useFetch";
import { Badge, Modal, Spinner, Empty, Field, Pagination, act } from "./ui";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { fdate } from "../utils/format";

export default function SupportCenter() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const [page, setPage] = useState(1);
  const { data, pagination, loading, reload } = useFetch("/support", { page });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ subject: "", message: "" });
  const [active, setActive] = useState(null);
  const [reply, setReply] = useState("");

  const create = async (e) => { e.preventDefault(); await act(api.post("/support", form), "Ticket created", () => { setOpen(false); setForm({ subject: "", message: "" }); reload(); }); };
  const openTicket = async (id) => setActive((await api.get(`/support/${id}`)).data.data);
  const send = async () => { if (!reply.trim()) return; const r = await act(api.post(`/support/${active._id}/messages`, { text: reply }), "", null); if (r) { setActive(r.data.data); setReply(""); reload(); } };
  const setStatus = async (status) => { const r = await act(api.put(`/support/${active._id}/status`, { status }), "Status updated"); if (r) { setActive({ ...active, status }); reload(); } };

  return (
    <div>
      <div className="flex justify-between items-center mb-4"><h1 className="text-xl font-bold">Support {isAdmin ? "Tickets" : "Center"}</h1>{!isAdmin && <button className="btn" onClick={() => setOpen(true)}>New ticket</button>}</div>
      {loading ? <Spinner /> : !data?.length ? <Empty text="No support tickets" /> : (
        <div className="space-y-2">
          {data.map((t) => (
            <button key={t._id} onClick={() => openTicket(t._id)} className="card w-full text-left flex justify-between items-center hover:border-brand">
              <div><p className="font-medium">{t.subject}</p><p className="text-xs text-gray-500">{isAdmin ? `${t.userId?.name} (${t.role}) - ` : ""}{fdate(t.updatedAt)} - {t.messages.length} message(s)</p></div><Badge status={t.status} />
            </button>
          ))}
          <Pagination pagination={pagination} onPage={setPage} />
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="New support ticket">
        <form onSubmit={create} className="space-y-3">
          <Field label="Subject"><input required className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
          <Field label="Message"><textarea required rows={4} className="input" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></Field>
          <button className="btn">Submit</button>
        </form>
      </Modal>
      <Modal open={!!active} onClose={() => setActive(null)} title={active?.subject} wide>
        {active && (
          <div>
            <div className="flex items-center gap-2 mb-3"><Badge status={active.status} />
              {isAdmin && ["in_progress", "resolved", "closed"].map((s) => <button key={s} onClick={() => setStatus(s)} className="btn-outline !py-0.5 text-xs">{s.replace("_", " ")}</button>)}
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto mb-3">
              {active.messages.map((m, i) => (
                <div key={i} className={`p-3 rounded-lg text-sm ${m.senderRole === "admin" ? "bg-orange-50" : "bg-gray-100"}`}>
                  <p className="text-xs text-gray-500 mb-1">{m.senderRole === "admin" ? "VENDORA Support" : active.userId?.name} - {fdate(m.at)}</p>{m.text}
                </div>
              ))}
            </div>
            <textarea rows={3} className="input" placeholder="Write a reply..." value={reply} onChange={(e) => setReply(e.target.value)} />
            <button className="btn mt-2" onClick={send}>Send reply</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
