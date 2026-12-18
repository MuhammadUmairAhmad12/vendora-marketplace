import { useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import { ShoppingCart, Heart, Search, Store, GitCompare, Menu, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import useFetch from "../hooks/useFetch";
import NotificationBell from "../components/NotificationBell";
import { Toaster } from "../components/ui";

export default function StoreLayout() {
  const nav = useNavigate();
  const { user, logout } = useAuth();
  const { count, wish, compare } = useCart();
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);
  const { data: cats } = useFetch("/categories");
  const { data: site } = useFetch("/settings/public");
  const roots = (cats || []).filter((c) => !c.parentId);
  const submit = (e) => { e.preventDefault(); nav(`/products?q=${encodeURIComponent(q)}`); };
  const dash = user?.role === "admin" ? "/admin" : user?.role === "seller" ? "/seller" : null;

  return (
    <div className="min-h-screen flex flex-col">
      <Toaster />
      <header className="bg-white border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-4">
          <button className="md:hidden" onClick={() => setMenu(!menu)}><Menu /></button>
          <Link to="/" className="flex items-center gap-2 font-bold text-xl"><span className="w-8 h-8 bg-brand rounded-lg flex items-center justify-center"><Store size={18} className="text-white" /></span>VENDORA</Link>
          <form onSubmit={submit} className="hidden md:flex flex-1 max-w-xl relative">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products, brands..." className="input !mt-0 pr-10" />
            <button className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500"><Search size={18} /></button>
          </form>
          <nav className="ml-auto flex items-center gap-1 text-sm">
            <Link to="/shops" className="hidden md:block px-2 hover:text-brand">Shops</Link>
            <Link to="/compare" className="relative p-2" title="Compare"><GitCompare size={20} />{compare.length > 0 && <span className="absolute -top-0.5 -right-0.5 bg-charcoal text-white text-[10px] rounded-full px-1.5">{compare.length}</span>}</Link>
            {user?.role === "customer" && <>
              <Link to="/wishlist" className="relative p-2" title="Wishlist"><Heart size={20} />{wish.length > 0 && <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[10px] rounded-full px-1.5">{wish.length}</span>}</Link>
              <Link to="/cart" className="relative p-2" title="Cart"><ShoppingCart size={20} />{count > 0 && <span className="absolute -top-0.5 -right-0.5 bg-brand text-white text-[10px] rounded-full px-1.5">{count}</span>}</Link>
            </>}
            {user && <NotificationBell />}
            {user ? (
              <div className="flex items-center gap-2 ml-2">
                {dash ? <Link to={dash} className="btn !py-1.5">{user.role === "admin" ? "Admin Panel" : "Seller Dashboard"}</Link>
                  : <><Link to="/orders" className="hidden md:block px-2 hover:text-brand">Orders</Link><Link to="/account" className="hidden md:block px-2 hover:text-brand">{user.name.split(" ")[0]}</Link></>}
                <button onClick={() => { logout(); nav("/"); }} title="Logout" className="p-2"><LogOut size={18} /></button>
              </div>
            ) : (
              <div className="flex items-center gap-2 ml-2"><Link to="/login" className="btn-outline">Login</Link><Link to="/register" className="btn">Register</Link></div>
            )}
          </nav>
        </div>
        <div className="border-t hidden md:block"><div className="max-w-7xl mx-auto px-4 h-10 flex items-center gap-5 text-sm overflow-x-auto">
          {roots.map((c) => <Link key={c._id} to={`/products?category=${c.slug}`} className="whitespace-nowrap hover:text-brand">{c.name}</Link>)}
        </div></div>
        {menu && <div className="md:hidden border-t p-3 space-y-2 bg-white">
          <form onSubmit={submit}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search..." className="input !mt-0" /></form>
          <Link to="/shops" className="block" onClick={() => setMenu(false)}>Shops</Link>
          {roots.map((c) => <Link key={c._id} onClick={() => setMenu(false)} to={`/products?category=${c.slug}`} className="block text-sm text-gray-600">{c.name}</Link>)}
          {user?.role === "customer" && <><Link to="/orders" className="block" onClick={() => setMenu(false)}>My orders</Link><Link to="/account" className="block" onClick={() => setMenu(false)}>Account</Link></>}
        </div>}
      </header>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6"><Outlet /></main>
      <footer className="bg-charcoal text-gray-300 mt-10">
        <div className="max-w-7xl mx-auto px-4 py-8 grid md:grid-cols-3 gap-6 text-sm">
          <div><p className="text-white font-bold text-lg">VENDORA</p><p className="text-brand">{site?.tagline}</p><p className="mt-2 text-gray-400">Pakistan multi-vendor marketplace.</p></div>
          <div className="space-y-1"><p className="text-white font-medium">Information</p>
            <Link className="block hover:text-white" to="/page/returnPolicy">Return policy</Link><Link className="block hover:text-white" to="/page/privacyPolicy">Privacy policy</Link><Link className="block hover:text-white" to="/page/terms">Terms and conditions</Link>
            <Link className="block hover:text-white" to="/register">Become a seller</Link></div>
          <div className="space-y-1"><p className="text-white font-medium">Contact</p><p>{site?.contact?.email}</p><p>{site?.contact?.phone}</p><p>{site?.contact?.address}</p></div>
        </div>
        <p className="text-center text-xs py-3 border-t border-gray-700">(c) {new Date().getFullYear()} VENDORA. All rights reserved.</p>
      </footer>
    </div>
  );
}
