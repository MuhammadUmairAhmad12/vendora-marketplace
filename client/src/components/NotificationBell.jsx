import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import api from "../services/api";
import { fdate } from "../utils/format";

export default function NotificationBell() {
  const [data, setData] = useState({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const load = async () => { try { setData((await api.get("/notifications")).data.data); } catch { /* ignore */ } };
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []);
  const readAll = async () => { await api.put("/notifications/read-all"); load(); };
  return (
    <div className="relative">
      <button onClick={() => { setOpen(!open); if (!open) load(); }} className="relative p-2"><Bell size={20} />
        {data.unread > 0 && <span className="absolute -top-0.5 -right-0.5 bg-brand text-white text-[10px] rounded-full px-1.5">{data.unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white border rounded-xl shadow-xl z-50 text-sm text-charcoal">
          <div className="flex justify-between items-center p-3 border-b"><b>Notifications</b><button onClick={readAll} className="text-xs text-brand">Mark all read</button></div>
          <div className="max-h-80 overflow-y-auto">
            {data.items.length === 0 && <p className="p-4 text-gray-500 text-center">No notifications</p>}
            {data.items.map((n) => (
              <Link key={n._id} to={n.link || "#"} onClick={() => { api.put(`/notifications/${n._id}/read`); setOpen(false); load(); }} className={`block px-3 py-2 border-b hover:bg-gray-50 ${n.isRead ? "" : "bg-orange-50"}`}>
                <p className="font-medium">{n.title}</p><p className="text-gray-600 text-xs">{n.message}</p><p className="text-gray-400 text-[10px]">{fdate(n.createdAt)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
