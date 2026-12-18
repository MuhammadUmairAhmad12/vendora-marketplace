import { useState } from "react";
import { NavLink, Outlet, Link, useNavigate } from "react-router-dom";
import { Store, LogOut, Menu } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import NotificationBell from "../components/NotificationBell";
import { Toaster } from "../components/ui";

export default function DashboardLayout({ title, links, base }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen flex bg-gray-50">
      <Toaster />
      <aside className={`${open ? "block" : "hidden"} md:block fixed md:sticky top-0 z-30 h-screen w-60 bg-charcoal text-gray-300 shrink-0 overflow-y-auto`}>
        <div className="p-4 flex items-center gap-2 text-white font-bold text-lg"><span className="w-8 h-8 bg-brand rounded-lg flex items-center justify-center"><Store size={18} /></span>VENDORA</div>
        <p className="px-4 text-xs uppercase tracking-wide text-gray-500 mb-2">{title}</p>
        <nav className="px-2 space-y-1">
          {links.map(([to, text, Icon]) => (
            <NavLink key={to} to={to === "" ? base : `${base}/${to}`} end={to === ""} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${isActive ? "bg-brand text-white" : "hover:bg-gray-700"}`}>
              <Icon size={16} />{text}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex-1 min-w-0">
        <header className="bg-white border-b h-14 flex items-center justify-between px-4 sticky top-0 z-20">
          <button className="md:hidden" onClick={() => setOpen(!open)}><Menu /></button>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link to="/" className="text-brand font-medium">View store</Link>
            <NotificationBell />
            <span className="hidden sm:block text-gray-600">{user.name}</span>
            <button onClick={() => { logout(); nav("/"); }} title="Logout"><LogOut size={18} /></button>
          </div>
        </header>
        <main className="p-4 md:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
