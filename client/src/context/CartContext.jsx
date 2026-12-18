import { createContext, useContext, useEffect, useState, useCallback } from "react";
import api, { errMsg } from "../services/api";
import { useAuth } from "./AuthContext";
import { toast } from "../components/ui";

const CartContext = createContext(null);
export const useCart = () => useContext(CartContext);

export function CartProvider({ children }) {
  const { user } = useAuth();
  const isCustomer = user?.role === "customer";
  const [cart, setCart] = useState(null);
  const [wish, setWish] = useState([]);
  const [compare, setCompare] = useState(() => JSON.parse(localStorage.getItem("vendora_compare") || "[]"));

  const refresh = useCallback(async () => {
    if (!isCustomer) { setCart(null); setWish([]); return; }
    try {
      const [c, w] = await Promise.all([api.get("/cart"), api.get("/wishlist")]);
      setCart(c.data.data); setWish(w.data.data.map((p) => p._id));
    } catch { /* ignore */ }
  }, [isCustomer]);
  useEffect(() => { refresh(); }, [refresh]);

  const guard = () => {
    if (!user) { toast("Please log in first", "error"); return false; }
    if (!isCustomer) { toast("Only customer accounts can shop", "error"); return false; }
    return true;
  };
  const call = async (p, msg) => {
    try { const r = await p; setCart(r.data.data); if (msg) toast(msg); return true; }
    catch (e) { toast(errMsg(e), "error"); return false; }
  };
  const addToCart = (id, qty = 1) => guard() && call(api.post("/cart", { productId: id, qty }), "Added to cart");
  const updateQty = (id, qty) => call(api.put(`/cart/${id}`, { qty }));
  const removeItem = (id) => call(api.delete(`/cart/${id}`));
  const applyCoupon = (code) => call(api.post("/cart/coupon", { code }), "Coupon applied");
  const removeCoupon = () => call(api.delete("/cart/coupon"));
  const toggleWish = async (id) => {
    if (!guard()) return;
    try {
      const r = await api.post(`/wishlist/${id}`);
      setWish((w) => (r.data.data.added ? [...w, id] : w.filter((x) => x !== id)));
      toast(r.data.data.added ? "Saved to wishlist" : "Removed from wishlist");
    } catch (e) { toast(errMsg(e), "error"); }
  };
  const toggleCompare = (id) => {
    setCompare((c) => {
      let n = c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
      if (n.length > 4) { toast("You can compare up to 4 products", "error"); n = c; }
      localStorage.setItem("vendora_compare", JSON.stringify(n));
      return n;
    });
  };
  const count = cart?.items?.reduce((n, i) => n + i.qty, 0) || 0;
  return <CartContext.Provider value={{ cart, count, wish, compare, refresh, addToCart, updateQty, removeItem, applyCoupon, removeCoupon, toggleWish, toggleCompare }}>{children}</CartContext.Provider>;
}
