import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Trash2, Printer } from "lucide-react";
import useFetch from "../../hooks/useFetch";
import { useCart } from "../../context/CartContext";
import { Spinner, Empty, Badge, Pagination, Modal, Field, ErrorBox, toast, act } from "../../components/ui";
import ProductCard from "../../components/ProductCard";
import api, { errMsg } from "../../services/api";
import { pkr, fdate, img, label } from "../../utils/format";

export function Cart() {
  const { cart, updateQty, removeItem, applyCoupon, removeCoupon } = useCart();
  const [code, setCode] = useState("");
  if (!cart) return <Spinner />;
  if (!cart.items.length) return <div className="text-center py-16"><Empty text="Your cart is empty" /><Link to="/products" className="btn mt-4">Continue shopping</Link></div>;
  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-6">
      <div className="space-y-4">
        <h1 className="text-xl font-bold">Shopping cart</h1>
        {cart.groups.map((g) => (
          <div key={String(g.sellerId)} className="card">
            <p className="font-medium text-sm mb-3">Sold by {g.shopName}</p>
            {g.items.map((it) => {
              const line = cart.items.find((x) => String(x.product._id) === String(it.productId));
              return (
                <div key={String(it.productId)} className="flex gap-3 py-3 border-t first:border-0 items-center">
                  <img src={img(it.image)} className="w-16 h-16 rounded object-cover" />
                  <div className="flex-1 min-w-0"><Link to={`/products/${line?.product.slug}`} className="font-medium text-sm hover:text-brand line-clamp-1">{it.name}</Link><p className="text-sm text-brand">{pkr(it.price)}</p>{line && line.qty > line.product.stock && <p className="text-xs text-red-600">Only {line.product.stock} in stock</p>}</div>
                  <div className="flex items-center border rounded-lg"><button className="px-2 py-1" onClick={() => updateQty(it.productId, it.qty - 1)}>-</button><span className="px-2 text-sm">{it.qty}</span><button className="px-2 py-1" onClick={() => updateQty(it.productId, it.qty + 1)}>+</button></div>
                  <b className="w-24 text-right text-sm">{pkr(it.lineTotal)}</b>
                  <button onClick={() => removeItem(it.productId)} className="text-red-500"><Trash2 size={16} /></button>
                </div>
              );
            })}
            <p className="text-xs text-gray-500 text-right border-t pt-2">Seller subtotal {pkr(g.subtotal)} - Shipping {g.shippingFee ? pkr(g.shippingFee) : "Free"}</p>
          </div>
        ))}
      </div>
      <aside className="card h-fit space-y-3 text-sm">
        <h2 className="font-bold">Order summary</h2>
        {cart.couponCode ? <div className="flex justify-between bg-green-50 rounded p-2"><span>Coupon <b>{cart.couponCode}</b></span><button className="text-red-600 text-xs" onClick={removeCoupon}>Remove</button></div>
          : <div className="flex gap-2"><input className="input !mt-0" placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn-outline" onClick={async () => { if (await applyCoupon(code)) setCode(""); }}>Apply</button></div>}
        {cart.couponError && <p className="text-xs text-red-600">{cart.couponError}</p>}
        <div className="flex justify-between"><span>Subtotal</span><span>{pkr(cart.subtotal)}</span></div>
        <div className="flex justify-between text-green-700"><span>Discount</span><span>- {pkr(cart.discount)}</span></div>
        <div className="flex justify-between"><span>Shipping</span><span>{pkr(cart.shippingFee)}</span></div>
        <div className="flex justify-between font-bold text-base border-t pt-3"><span>Total</span><span className="text-brand">{pkr(cart.total)}</span></div>
        <Link to="/checkout" className="btn w-full">Proceed to checkout</Link>
      </aside>
    </div>
  );
}

export function Checkout() {
  const { cart, refresh } = useCart();
  const nav = useNavigate();
  const { data: addrs } = useFetch("/addresses");
  const [sel, setSel] = useState("");
  const [form, setForm] = useState({ fullName: "", phone: "", street: "", city: "", province: "", postalCode: "" });
  const [pay, setPay] = useState("cod");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (addrs?.length) setSel((s) => s || (addrs.find((a) => a.isDefault) || addrs[0])._id); }, [addrs]);
  if (!cart) return <Spinner />;
  if (!cart.items.length) return <Empty text="Your cart is empty" />;
  const place = async () => {
    setBusy(true);
    try {
      const r = await api.post("/orders", { paymentMethod: pay, ...(sel ? { addressId: sel } : { shippingAddress: form }) });
      await refresh(); toast("Order placed successfully"); nav(`/orders/${r.data.data.order._id}`);
    } catch (e) { toast(errMsg(e), "error"); } finally { setBusy(false); }
  };
  const F = (k, l, extra = {}) => <Field label={l}><input className="input" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...extra} /></Field>;
  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-6">
      <div className="space-y-4">
        <h1 className="text-xl font-bold">Checkout</h1>
        <div className="card space-y-3"><h2 className="font-semibold">Shipping address</h2>
          {addrs?.map((a) => <label key={a._id} className="flex gap-2 items-start text-sm border rounded-lg p-3 cursor-pointer"><input type="radio" checked={sel === a._id} onChange={() => setSel(a._id)} /><span><b>{a.label}</b> - {a.fullName}, {a.phone}<br />{a.street}, {a.city}</span></label>)}
          {addrs?.length > 0 && <label className="flex gap-2 items-center text-sm"><input type="radio" checked={sel === ""} onChange={() => setSel("")} />Use a new address</label>}
          {sel === "" && <div className="grid sm:grid-cols-2 gap-3">{F("fullName", "Full name")}{F("phone", "Phone")}{F("street", "Street address")}{F("city", "City")}{F("province", "Province")}{F("postalCode", "Postal code")}</div>}
        </div>
        <div className="card space-y-2"><h2 className="font-semibold">Payment method</h2>
          <label className="flex gap-2 items-center text-sm border rounded-lg p-3"><input type="radio" checked={pay === "cod"} onChange={() => setPay("cod")} />Cash on Delivery</label>
          <label className="flex gap-2 items-center text-sm border rounded-lg p-3"><input type="radio" checked={pay === "sandbox"} onChange={() => setPay("sandbox")} />Online payment (SANDBOX test mode - no real money is charged)</label>
        </div>
        {cart.groups.map((g) => <div key={String(g.sellerId)} className="card text-sm"><p className="font-medium">Order from {g.shopName}</p>{g.items.map((i) => <p key={String(i.productId)} className="flex justify-between text-gray-600"><span>{i.name} x {i.qty}</span><span>{pkr(i.lineTotal)}</span></p>)}<p className="flex justify-between border-t mt-2 pt-1"><span>Shipping {g.shippingFee ? "" : "(free)"}</span><b>{pkr(g.total)}</b></p></div>)}
      </div>
      <aside className="card h-fit space-y-2 text-sm">
        <h2 className="font-bold">Summary</h2>
        <div className="flex justify-between"><span>Subtotal</span><span>{pkr(cart.subtotal)}</span></div>
        <div className="flex justify-between text-green-700"><span>Discount {cart.couponCode && `(${cart.couponCode})`}</span><span>- {pkr(cart.discount)}</span></div>
        <div className="flex justify-between"><span>Shipping</span><span>{pkr(cart.shippingFee)}</span></div>
        <div className="flex justify-between font-bold text-base border-t pt-3"><span>Total</span><span className="text-brand">{pkr(cart.total)}</span></div>
        <button disabled={busy} className="btn w-full" onClick={place}>{busy ? "Placing order..." : "Place order"}</button>
      </aside>
    </div>
  );
}

export function Orders() {
  const [page, setPage] = useState(1);
  const { data, pagination, loading, error } = useFetch("/orders", { page });
  if (loading) return <Spinner />;
  return (
    <div><h1 className="text-xl font-bold mb-4">My orders</h1><ErrorBox error={error} />
      {!data?.length ? <Empty text="You have not placed any orders yet" /> : <div className="space-y-3">{data.map((o) => (
        <Link key={o._id} to={`/orders/${o._id}`} className="card block hover:border-brand">
          <div className="flex flex-wrap justify-between gap-2"><div><b>{o.orderNumber}</b><p className="text-xs text-gray-500">{fdate(o.createdAt)} - {o.paymentMethod === "cod" ? "Cash on delivery" : "Online (sandbox)"}</p></div><div className="text-right"><Badge status={o.status} /><p className="font-bold text-brand mt-1">{pkr(o.total)}</p></div></div>
          <div className="flex gap-2 mt-3">{o.subOrders.flatMap((s) => s.items).slice(0, 6).map((it, i) => <img key={i} src={img(it.image)} className="w-12 h-12 rounded object-cover" />)}</div>
        </Link>))}</div>}
      <Pagination pagination={pagination} onPage={setPage} />
    </div>
  );
}

const STEPS = ["pending", "confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered"];

export function OrderDetail() {
  const { id } = useParams();
  const { data, loading, error, reload } = useFetch(`/orders/${id}`);
  const [ret, setRet] = useState(null);
  const [reason, setReason] = useState("");
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const { order, subOrders, payments, returns } = data;
  const canCancel = subOrders.some((s) => ["pending", "confirmed"].includes(s.status));

  const printInvoice = () => {
    const rows = subOrders.flatMap((s) => s.items.map((i) => `<tr><td>${i.name}</td><td>${s.shopId?.name || ""}</td><td>${i.qty}</td><td>${pkr(i.price)}</td><td>${pkr(i.lineTotal)}</td></tr>`)).join("");
    const a = order.shippingAddress;
    const w = window.open("", "_blank");
    w.document.write(`<html><head><title>Invoice ${order.orderNumber}</title><style>body{font-family:Arial;padding:32px;color:#1f2937}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}.r{text-align:right}</style></head><body><h1 style="color:#f97316;margin:0">VENDORA</h1><p>Shop Smart. Sell More.</p><h3>Invoice ${order.orderNumber}</h3><p>Date: ${fdate(order.createdAt)}<br/>Payment: ${order.paymentMethod === "cod" ? "Cash on delivery" : "Online (sandbox)"} (${order.paymentStatus})</p><p><b>Ship to:</b><br/>${a.fullName}, ${a.phone}<br/>${a.street}, ${a.city}</p><table><tr><th>Item</th><th>Seller</th><th>Qty</th><th>Price</th><th>Total</th></tr>${rows}</table><p class="r">Subtotal: ${pkr(order.subtotal)}<br/>Discount: - ${pkr(order.discount)}<br/>Shipping: ${pkr(order.shippingFee)}<br/><b>Grand total: ${pkr(order.total)}</b></p></body></html>`);
    w.document.close(); w.focus(); w.print();
  };
  const cancel = async () => { if (confirm("Cancel the cancellable parts of this order?")) await act(api.put(`/orders/${id}/cancel`), "Order cancelled", reload); };
  const payNow = () => act(api.post(`/payments/sandbox/${id}`), "Sandbox payment recorded", reload);
  const submitReturn = async (e) => { e.preventDefault(); await act(api.post(`/orders/suborders/${ret}/return`, { reason }), "Return requested", () => { setRet(null); setReason(""); reload(); }); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div><h1 className="text-xl font-bold">{order.orderNumber}</h1><p className="text-sm text-gray-500">Placed {fdate(order.createdAt)}</p></div>
        <div className="flex gap-2 items-center"><Badge status={order.status} /><button className="btn-outline" onClick={printInvoice}><Printer size={14} />Invoice</button>
          {canCancel && <button className="btn-danger" onClick={cancel}>Cancel order</button>}
          {order.paymentMethod === "sandbox" && payments.some((p) => p.status === "pending") && <button className="btn" onClick={payNow}>Pay now (sandbox)</button>}</div>
      </div>
      <div className="grid md:grid-cols-3 gap-4 text-sm">
        <div className="card"><p className="font-semibold mb-1">Shipping address</p>{order.shippingAddress.fullName}<br />{order.shippingAddress.phone}<br />{order.shippingAddress.street}, {order.shippingAddress.city}</div>
        <div className="card"><p className="font-semibold mb-1">Payment</p>{order.paymentMethod === "cod" ? "Cash on delivery" : "Online (sandbox test)"}<br /><Badge status={order.paymentStatus} /></div>
        <div className="card"><p className="font-semibold mb-1">Totals</p>Subtotal {pkr(order.subtotal)}<br />Discount - {pkr(order.discount)}{order.couponCode && ` (${order.couponCode})`}<br />Shipping {pkr(order.shippingFee)}<br /><b className="text-brand">Total {pkr(order.total)}</b></div>
      </div>
      {subOrders.map((s) => {
        const step = STEPS.indexOf(s.status);
        const r = returns.find((x) => String(x.subOrderId) === String(s._id));
        return (
          <div key={s._id} className="card">
            <div className="flex justify-between items-center mb-3"><p className="font-medium">Sold by {s.shopId?.name}</p><Badge status={s.status} /></div>
            {s.items.map((i) => <div key={String(i.productId)} className="flex gap-3 items-center py-2 border-t first:border-0"><img src={img(i.image)} className="w-14 h-14 rounded object-cover" /><Link to={`/products/${i.productId}`} className="flex-1 text-sm hover:text-brand">{i.name} x {i.qty}</Link><b className="text-sm">{pkr(i.lineTotal)}</b>{s.status === "delivered" && <Link to={`/products/${i.productId}`} className="btn-outline text-xs">Write review</Link>}</div>)}
            {step >= 0 && <div className="flex mt-4 text-[11px] text-center">{STEPS.map((t, i) => <div key={t} className="flex-1"><div className={`h-1.5 ${i <= step ? "bg-brand" : "bg-gray-200"} ${i === 0 ? "rounded-l" : ""} ${i === STEPS.length - 1 ? "rounded-r" : ""}`} /><span className={i <= step ? "text-charcoal" : "text-gray-400"}>{label(t)}</span></div>)}</div>}
            {s.shipping?.trackingNumber && <p className="text-sm mt-3">Courier: <b>{s.shipping.courier}</b> - Tracking: <b>{s.shipping.trackingNumber}</b></p>}
            <details className="mt-3 text-xs text-gray-600"><summary className="cursor-pointer">Status history</summary>{s.statusHistory.map((h, i) => <p key={i}>{fdate(h.at)} - {label(h.status)} {h.note && `(${h.note})`}</p>)}</details>
            {s.status === "delivered" && <button className="btn-outline mt-3" onClick={() => setRet(s._id)}>Request return / refund</button>}
            {r && <p className="text-sm mt-3">Return request: <Badge status={r.status} /> {r.status === "refunded" && `Refunded ${pkr(r.refundAmount)}`}</p>}
          </div>
        );
      })}
      <Modal open={!!ret} onClose={() => setRet(null)} title="Request a return"><form onSubmit={submitReturn} className="space-y-3"><Field label="Reason for return"><textarea required rows={3} className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field><button className="btn">Submit request</button></form></Modal>
    </div>
  );
}

export function Wishlist() {
  const { data, loading, reload } = useFetch("/wishlist");
  const { addToCart, toggleWish } = useCart();
  if (loading) return <Spinner />;
  return (
    <div><h1 className="text-xl font-bold mb-4">My wishlist</h1>
      {!data?.length ? <Empty text="Your wishlist is empty" /> : <div className="grid grid-cols-2 md:grid-cols-4 gap-4">{data.map((p) => (
        <div key={p._id}><ProductCard p={p} /><div className="flex gap-2 mt-2"><button className="btn-outline flex-1 text-xs" onClick={async () => { if (await addToCart(p._id)) { await toggleWish(p._id); reload(); } }}>Move to cart</button><button className="btn-outline text-xs" onClick={async () => { await toggleWish(p._id); reload(); }}>Remove</button></div></div>))}</div>}
    </div>
  );
}
