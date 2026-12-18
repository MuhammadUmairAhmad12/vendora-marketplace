import { useEffect, useState } from "react";
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import useFetch from "../../hooks/useFetch";
import { useAuth } from "../../context/AuthContext";
import { Spinner, Stat, Badge, DataTable, Pagination, Modal, Field, ImageInput, Empty, ErrorBox, Stars, act, toast } from "../../components/ui";
import api, { errMsg } from "../../services/api";
import { pkr, fdate, label, img } from "../../utils/format";

const PeriodSelect = ({ value, onChange }) => (
  <select className="input !w-auto !mt-0" value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="daily">Daily (30 days)</option><option value="weekly">Weekly (12 weeks)</option><option value="monthly">Monthly (12 months)</option><option value="yearly">Yearly</option>
  </select>
);

export function SellerDashboard() {
  const { seller, refresh } = useAuth();
  const [period, setPeriod] = useState("monthly");
  const { data: d, loading, error } = useFetch("/seller/dashboard");
  const { data: s } = useFetch("/analytics/seller", { period });
  useEffect(() => { refresh(); }, []);
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const w = d.wallet;
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Seller overview</h1>
      {seller && seller.status !== "approved" && <div className="card bg-yellow-50 border-yellow-200 text-sm">Your seller account is <b>{seller.status}</b>{seller.rejectionReason ? `: ${seller.rejectionReason}` : ". Complete your business verification in Shop Settings. An admin must approve you before you can list products."}</div>}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat title="Total sales" value={pkr(d.totalSales)} /><Stat title="Total orders" value={d.totalOrders} /><Stat title="Pending orders" value={d.pending} tone="text-yellow-600" /><Stat title="Processing" value={d.processing} />
        <Stat title="Completed orders" value={d.completed} tone="text-green-600" /><Stat title="Products" value={d.products} sub={`${d.totalStock} units in stock`} /><Stat title="Low stock products" value={d.lowStock} tone={d.lowStock ? "text-red-600" : ""} /><Stat title="Platform commission" value={pkr(w.commission)} />
        <Stat title="Gross revenue (delivered)" value={pkr(w.gross)} /><Stat title="Net earnings" value={pkr(w.net)} tone="text-green-600" /><Stat title="Available to withdraw" value={pkr(w.available)} /><Stat title="Pending payouts" value={pkr(w.pendingPayouts)} />
      </div>
      <div className="card"><div className="flex justify-between items-center mb-3"><h2 className="font-semibold">Sales and earnings</h2><PeriodSelect value={period} onChange={setPeriod} /></div>
        <div className="h-72"><ResponsiveContainer><LineChart data={s?.sales || []}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="_id" fontSize={11} /><YAxis fontSize={11} /><Tooltip formatter={(v) => pkr(v)} /><Legend /><Line type="monotone" dataKey="sales" stroke="#f97316" name="Sales" strokeWidth={2} /><Line type="monotone" dataKey="earnings" stroke="#1f2937" name="Net earnings" strokeWidth={2} /></LineChart></ResponsiveContainer></div></div>
      <div className="grid lg:grid-cols-2 gap-4">
        <div><h2 className="font-semibold mb-2">Best-selling products</h2><DataTable columns={[{ h: "Product", r: (r) => r.name }, { h: "Units", r: (r) => r.units }, { h: "Revenue", r: (r) => pkr(r.revenue) }]} rows={d.top} /></div>
        <div><h2 className="font-semibold mb-2">Recent orders</h2><DataTable columns={[{ h: "Order", r: (r) => r.orderNumber }, { h: "Total", r: (r) => pkr(r.total) }, { h: "Status", r: (r) => <Badge status={r.status} /> }]} rows={d.recent} /></div>
      </div>
    </div>
  );
}

const emptyProduct = { name: "", description: "", brand: "", categoryId: "", price: "", discountPrice: "", stock: 0, lowStockThreshold: 5, images: [], specsText: "", variantsText: "", isActive: true };
const toForm = (p) => ({ ...emptyProduct, ...p, categoryId: p.categoryId?._id || p.categoryId, discountPrice: p.discountPrice ?? "", specsText: (p.specs || []).map((s) => `${s.key}: ${s.value}`).join("\n"), variantsText: (p.variants || []).map((v) => `${v.name}: ${v.options.join(", ")}`).join("\n") });

export function SellerProducts() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [low, setLow] = useState(false);
  const { data, pagination, loading, reload } = useFetch("/seller/products", { page, q, status, low: low ? "true" : "" });
  const { data: cats } = useFetch("/categories");
  const [form, setForm] = useState(null);
  const [stockFor, setStockFor] = useState(null);
  const [st, setSt] = useState({ type: "in", qty: 1, reason: "" });

  const save = async (e) => {
    e.preventDefault();
    const lines = (t) => t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => l.split(":"));
    const body = { ...form, discountPrice: form.discountPrice === "" ? null : Number(form.discountPrice), price: Number(form.price), stock: Number(form.stock), lowStockThreshold: Number(form.lowStockThreshold),
      specs: lines(form.specsText).map(([k, ...v]) => ({ key: k.trim(), value: v.join(":").trim() })),
      variants: lines(form.variantsText).map(([k, ...v]) => ({ name: k.trim(), options: v.join(":").split(",").map((x) => x.trim()).filter(Boolean) })) };
    await act(form._id ? api.put(`/seller/products/${form._id}`, body) : api.post("/seller/products", body), form._id ? "Product updated" : "Product created", () => { setForm(null); reload(); });
  };
  const adjust = async (e) => { e.preventDefault(); await act(api.post(`/seller/products/${stockFor._id}/stock`, st), "Stock updated", () => { setStockFor(null); setSt({ type: "in", qty: 1, reason: "" }); reload(); }); };
  const F = (k, l, p = {}) => <Field label={l}><input className="input" value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...p} /></Field>;

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4"><h1 className="text-xl font-bold">My products</h1><button className="btn" onClick={() => setForm(emptyProduct)}>Add product</button></div>
      <div className="flex flex-wrap gap-2 mb-3">
        <input className="input !mt-0 !w-60" placeholder="Search products" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select className="input !mt-0 !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={low} onChange={(e) => { setLow(e.target.checked); setPage(1); }} />Low stock only</label>
      </div>
      {loading ? <Spinner /> : <DataTable rows={data} columns={[
        { h: "Product", r: (p) => <div className="flex gap-2 items-center"><img src={img(p.images?.[0])} className="w-10 h-10 rounded object-cover" /><div><p className="font-medium">{p.name}</p><p className="text-xs text-gray-500">{p.categoryId?.name}</p></div></div> },
        { h: "Price", r: (p) => <>{pkr(p.discountPrice || p.price)}{p.discountPrice && <s className="block text-xs text-gray-400">{pkr(p.price)}</s>}</> },
        { h: "Stock", r: (p) => <span className={p.stock <= p.lowStockThreshold ? "text-red-600 font-semibold" : ""}>{p.stock}{p.stock === 0 ? " (out)" : p.stock <= p.lowStockThreshold ? " (low)" : ""}</span> },
        { h: "Approval", r: (p) => <><Badge status={p.status} />{p.rejectionReason && <p className="text-xs text-red-600">{p.rejectionReason}</p>}</> },
        { h: "Active", r: (p) => <Badge status={p.isActive ? "active" : "inactive"} /> },
        { h: "Actions", r: (p) => <div className="flex gap-2"><button className="btn-outline" onClick={() => setForm(toForm(p))}>Edit</button><button className="btn-outline" onClick={() => setStockFor(p)}>Stock</button>
          <button className="btn-outline text-red-600" onClick={async () => { if (confirm("Delete this product?")) await act(api.delete(`/seller/products/${p._id}`), "Deleted", reload); }}>Delete</button></div> },
      ]} />}
      <Pagination pagination={pagination} onPage={setPage} />
      <Modal wide open={!!form} onClose={() => setForm(null)} title={form?._id ? "Edit product" : "Add product"}>
        {form && <form onSubmit={save} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">{F("name", "Product name", { required: true })}{F("brand", "Brand")}
            <Field label="Category"><select required className="input" value={form.categoryId || ""} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}><option value="">Select category</option>{(cats || []).map((c) => <option key={c._id} value={c._id}>{c.parentId ? "- " : ""}{c.name}</option>)}</select></Field>
            {F("price", "Price (PKR)", { type: "number", min: 0, required: true })}{F("discountPrice", "Discount price (optional)", { type: "number", min: 0 })}
            {!form._id && F("stock", "Initial stock", { type: "number", min: 0 })}{F("lowStockThreshold", "Low-stock alert at", { type: "number", min: 0 })}</div>
          <Field label="Description"><textarea rows={3} className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Images (up to 8)"><ImageInput multiple value={form.images} onChange={(v) => setForm({ ...form, images: v })} /></Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Specifications (one per line, Key: Value)"><textarea rows={3} className="input" value={form.specsText} onChange={(e) => setForm({ ...form, specsText: e.target.value })} /></Field>
            <Field label="Variants (one per line, Size: S, M, L)"><textarea rows={3} className="input" value={form.variantsText} onChange={(e) => setForm({ ...form, variantsText: e.target.value })} /></Field></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Active (visible in store when approved)</label>
          <button className="btn">Save product</button></form>}
      </Modal>
      <Modal open={!!stockFor} onClose={() => setStockFor(null)} title={`Adjust stock: ${stockFor?.name}`}>
        <form onSubmit={adjust} className="space-y-3"><p className="text-sm">Current stock: <b>{stockFor?.stock}</b></p>
          <Field label="Type"><select className="input" value={st.type} onChange={(e) => setSt({ ...st, type: e.target.value })}><option value="in">Stock in (add)</option><option value="out">Stock out (remove)</option></select></Field>
          <Field label="Quantity"><input type="number" min="1" required className="input" value={st.qty} onChange={(e) => setSt({ ...st, qty: e.target.value })} /></Field>
          <Field label="Reason"><input className="input" value={st.reason} onChange={(e) => setSt({ ...st, reason: e.target.value })} /></Field><button className="btn">Update stock</button></form>
      </Modal>
    </div>
  );
}

export function SellerOrders() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const { data, pagination, loading, reload } = useFetch("/seller/orders", { page, status });
  const [ship, setShip] = useState(null);
  const [f, setF] = useState({ courier: "", trackingNumber: "" });
  const change = (o, s) => {
    if (s === "shipped") return setShip(o);
    if (s === "cancelled" && !confirm("Reject and cancel this order? Stock will be restored.")) return;
    act(api.put(`/seller/orders/${o._id}/status`, { status: s }), "Order updated", reload);
  };
  const doShip = async (e) => { e.preventDefault(); await act(api.put(`/seller/orders/${ship._id}/status`, { status: "shipped", ...f }), "Marked as shipped", () => { setShip(null); reload(); }); };
  return (
    <div><div className="flex justify-between items-center mb-4"><h1 className="text-xl font-bold">Orders</h1>
      <select className="input !mt-0 !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{["pending", "confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered", "cancelled", "return_requested", "returned", "refunded"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></div>
      {loading ? <Spinner /> : <DataTable rows={data} columns={[
        { h: "Order", r: (o) => <><b>{o.orderNumber}</b><p className="text-xs text-gray-500">{fdate(o.createdAt)}</p></> },
        { h: "Items", r: (o) => o.items.map((i) => <p key={String(i.productId)} className="text-xs">{i.name} x {i.qty}</p>) },
        { h: "Ship to", r: (o) => <span className="text-xs">{o.orderId?.shippingAddress?.fullName}<br />{o.orderId?.shippingAddress?.phone}<br />{o.orderId?.shippingAddress?.street}, {o.orderId?.shippingAddress?.city}<br /><b>{o.orderId?.paymentMethod === "cod" ? "Collect cash on delivery" : "Paid online (sandbox)"}</b></span> },
        { h: "Amount", r: (o) => <>{pkr(o.total)}<p className="text-xs text-gray-500">Commission {o.commissionRate}%: {pkr(o.commissionAmount)}</p><p className="text-xs text-green-700">You earn {pkr(o.sellerEarning)}</p></> },
        { h: "Status", r: (o) => <><Badge status={o.status} />{o.shipping?.trackingNumber && <p className="text-xs mt-1">{o.shipping.courier}: {o.shipping.trackingNumber}</p>}</> },
        { h: "Update", r: (o) => <div className="flex flex-wrap gap-1">{o.next.length === 0 ? <span className="text-xs text-gray-400">-</span> : o.next.map((s) => <button key={s} onClick={() => change(o, s)} className={s === "cancelled" ? "btn-danger !py-1 text-xs" : "btn !py-1 text-xs"}>{s === "cancelled" ? "Reject" : label(s)}</button>)}</div> },
      ]} />}
      <Pagination pagination={pagination} onPage={setPage} />
      <Modal open={!!ship} onClose={() => setShip(null)} title={`Ship ${ship?.orderNumber}`}><form onSubmit={doShip} className="space-y-3">
        <Field label="Courier"><input required className="input" placeholder="TCS, Leopards, M&P..." value={f.courier} onChange={(e) => setF({ ...f, courier: e.target.value })} /></Field>
        <Field label="Tracking number"><input required className="input" value={f.trackingNumber} onChange={(e) => setF({ ...f, trackingNumber: e.target.value })} /></Field><button className="btn">Mark as shipped</button></form></Modal>
    </div>
  );
}

export function SellerInventory() {
  const [page, setPage] = useState(1);
  const { data: low } = useFetch("/seller/products", { low: "true", limit: 50 });
  const { data, pagination, loading } = useFetch("/seller/inventory", { page });
  return (
    <div className="space-y-6"><h1 className="text-xl font-bold">Inventory</h1>
      <div><h2 className="font-semibold mb-2">Low-stock and out-of-stock alerts</h2>
        <DataTable empty="All products are sufficiently stocked" rows={low} columns={[{ h: "Product", r: (p) => p.name }, { h: "Stock", r: (p) => <b className="text-red-600">{p.stock}</b> }, { h: "Alert level", r: (p) => p.lowStockThreshold }, { h: "State", r: (p) => <Badge status={p.stock === 0 ? "rejected" : "pending"} /> }]} /></div>
      <div><h2 className="font-semibold mb-2">Stock movement history</h2>
        {loading ? <Spinner /> : <DataTable rows={data} columns={[{ h: "Date", r: (m) => fdate(m.createdAt) }, { h: "Product", r: (m) => m.productId?.name }, { h: "Type", r: (m) => label(m.type) }, { h: "Qty", r: (m) => <b className={m.qty < 0 ? "text-red-600" : "text-green-600"}>{m.qty > 0 ? "+" : ""}{m.qty}</b> }, { h: "Balance", r: (m) => m.balanceAfter }, { h: "Reason", r: (m) => m.reason }]} />}
        <Pagination pagination={pagination} onPage={setPage} /></div>
    </div>
  );
}

export function SellerReturns() {
  const { data, loading, reload } = useFetch("/seller/returns");
  const decide = (r, action) => act(api.put(`/seller/returns/${r._id}`, { action, note: action === "reject" ? prompt("Reason for rejecting") || "" : "" }), "Updated", reload);
  if (loading) return <Spinner />;
  return <div><h1 className="text-xl font-bold mb-4">Return requests</h1><DataTable rows={data} columns={[
    { h: "Order", r: (r) => r.subOrderId?.orderNumber }, { h: "Customer", r: (r) => r.customerId?.name }, { h: "Reason", r: (r) => r.reason }, { h: "Amount", r: (r) => pkr(r.subOrderId?.total) }, { h: "Status", r: (r) => <Badge status={r.status} /> },
    { h: "Action", r: (r) => r.status === "requested" ? <div className="flex gap-2"><button className="btn !py-1" onClick={() => decide(r, "approve")}>Approve</button><button className="btn-danger" onClick={() => decide(r, "reject")}>Reject</button></div> : r.status === "approved" ? <span className="text-xs text-gray-500">Waiting for admin refund</span> : "-" },
  ]} /></div>;
}

export function SellerReviews() {
  const { data, loading, reload } = useFetch("/seller/reviews");
  const reply = async (r) => { const text = prompt("Your reply", r.sellerReply?.text || ""); if (text) await act(api.put(`/reviews/${r._id}/reply`, { text }), "Reply posted", reload); };
  if (loading) return <Spinner />;
  return <div><h1 className="text-xl font-bold mb-4">Customer reviews</h1>{!data?.length ? <Empty text="No reviews yet" /> : <div className="space-y-3">{data.map((r) => (
    <div key={r._id} className="card text-sm"><div className="flex justify-between"><div><b>{r.productId?.name}</b><div><Stars value={r.rating} /> <span className="text-gray-500">by {r.customerId?.name}</span></div></div><span className="text-xs text-gray-400">{fdate(r.createdAt)}</span></div>
      <p className="mt-2">{r.comment || <i className="text-gray-400">No comment</i>}</p>{r.sellerReply?.text && <p className="mt-2 bg-orange-50 rounded p-2"><b>Your reply:</b> {r.sellerReply.text}</p>}
      <button className="btn-outline mt-2" onClick={() => reply(r)}>{r.sellerReply?.text ? "Edit reply" : "Reply"}</button></div>))}</div>}</div>;
}

export function SellerPayouts() {
  const { data, loading, reload } = useFetch("/seller/payouts");
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState("monthly");
  const { data: s } = useFetch("/analytics/seller", { period });
  if (loading) return <Spinner />;
  const w = data.wallet;
  const request = async (e) => { e.preventDefault(); await act(api.post("/seller/payouts", { amount }), "Payout requested", () => { setAmount(""); reload(); }); };
  return (
    <div className="space-y-6"><h1 className="text-xl font-bold">Earnings and payouts</h1>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4"><Stat title="Gross sales" value={pkr(w.gross)} /><Stat title="Platform commission" value={`- ${pkr(w.commission)}`} tone="text-red-600" /><Stat title="Net earnings" value={pkr(w.net)} tone="text-green-600" /><Stat title="Pending payouts" value={pkr(w.pendingPayouts)} /><Stat title="Available" value={pkr(w.available)} tone="text-brand" /></div>
      <p className="text-xs text-gray-500">Earnings count once an order is delivered. Commission rate is frozen at order time.</p>
      <form onSubmit={request} className="card flex flex-wrap items-end gap-3"><Field label="Request payout (min Rs. 500)"><input required type="number" min="500" max={w.available} className="input" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field><button className="btn">Request payout</button>
        {!data.payoutInfo?.accountNumber && <p className="text-xs text-red-600">Add payout account details in Shop Settings first.</p>}</form>
      <div><h2 className="font-semibold mb-2">Payout history</h2><DataTable rows={data.payouts} columns={[{ h: "Date", r: (p) => fdate(p.createdAt) }, { h: "Amount", r: (p) => pkr(p.amount) }, { h: "Status", r: (p) => <Badge status={p.status} /> }, { h: "Processed", r: (p) => fdate(p.processedAt) }, { h: "Admin note", r: (p) => p.adminNote || "-" }]} /></div>
      <div className="card"><div className="flex justify-between mb-3"><h2 className="font-semibold">Revenue chart</h2><PeriodSelect value={period} onChange={setPeriod} /></div>
        <div className="h-64"><ResponsiveContainer><BarChart data={s?.sales || []}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="_id" fontSize={11} /><YAxis fontSize={11} /><Tooltip formatter={(v) => pkr(v)} /><Legend /><Bar dataKey="sales" fill="#f97316" name="Gross" /><Bar dataKey="commission" fill="#9ca3af" name="Commission" /><Bar dataKey="earnings" fill="#1f2937" name="Net" /></BarChart></ResponsiveContainer></div></div>
    </div>
  );
}

export function ShopSettings() {
  const { seller, refresh } = useAuth();
  const { data: shop, loading, reload } = useFetch("/seller/shop");
  const [s, setS] = useState(null);
  const [v, setV] = useState(null);
  useEffect(() => { if (shop) setS({ ...shop, contact: shop.contact || {}, address: shop.address || {} }); }, [shop]);
  useEffect(() => { if (seller) setV({ businessName: seller.businessName, cnic: seller.cnic || "", documents: (seller.documents || []).map((d) => d.url), payoutInfo: seller.payoutInfo || {} }); }, [seller]);
  if (loading || !s || !v) return <Spinner />;
  const saveShop = async (e) => { e.preventDefault(); await act(api.put("/seller/shop", s), "Shop updated", reload); };
  const saveVerify = async (e) => { e.preventDefault(); await act(api.put("/seller/profile", { ...v, documents: v.documents.map((url, i) => ({ label: `Document ${i + 1}`, url })) }), "Business information saved", refresh); };
  return (
    <div className="space-y-6 max-w-3xl"><h1 className="text-xl font-bold">Shop settings</h1>
      <form onSubmit={saveShop} className="card space-y-3"><h2 className="font-semibold">Shop profile</h2>
        <Field label="Shop name"><input required className="input" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></Field>
        <Field label="Description"><textarea rows={3} className="input" value={s.description || ""} onChange={(e) => setS({ ...s, description: e.target.value })} /></Field>
        <div className="grid sm:grid-cols-2 gap-3"><Field label="Logo"><ImageInput value={s.logo} onChange={(x) => setS({ ...s, logo: x })} /></Field><Field label="Banner"><ImageInput value={s.banner} onChange={(x) => setS({ ...s, banner: x })} /></Field></div>
        <div className="grid sm:grid-cols-2 gap-3"><Field label="Contact phone"><input className="input" value={s.contact.phone || ""} onChange={(e) => setS({ ...s, contact: { ...s.contact, phone: e.target.value } })} /></Field><Field label="Contact email"><input className="input" value={s.contact.email || ""} onChange={(e) => setS({ ...s, contact: { ...s.contact, email: e.target.value } })} /></Field>
          <Field label="Street"><input className="input" value={s.address.street || ""} onChange={(e) => setS({ ...s, address: { ...s.address, street: e.target.value } })} /></Field><Field label="City"><input className="input" value={s.address.city || ""} onChange={(e) => setS({ ...s, address: { ...s.address, city: e.target.value } })} /></Field></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.isActive} onChange={(e) => setS({ ...s, isActive: e.target.checked })} />Shop is open (visible to customers)</label><button className="btn">Save shop</button></form>
      <form onSubmit={saveVerify} className="card space-y-3"><div className="flex justify-between"><h2 className="font-semibold">Business verification and payout details</h2><Badge status={seller.status} /></div>
        <div className="grid sm:grid-cols-2 gap-3"><Field label="Legal business name"><input required className="input" value={v.businessName} onChange={(e) => setV({ ...v, businessName: e.target.value })} /></Field><Field label="CNIC / NTN"><input className="input" value={v.cnic} onChange={(e) => setV({ ...v, cnic: e.target.value })} /></Field></div>
        <Field label="Verification documents (CNIC copy, business proof)"><ImageInput multiple value={v.documents} onChange={(x) => setV({ ...v, documents: x })} /></Field>
        <div className="grid sm:grid-cols-3 gap-3"><Field label="Payout method"><input className="input" placeholder="Bank / JazzCash" value={v.payoutInfo.method || ""} onChange={(e) => setV({ ...v, payoutInfo: { ...v.payoutInfo, method: e.target.value } })} /></Field>
          <Field label="Account title"><input className="input" value={v.payoutInfo.accountTitle || ""} onChange={(e) => setV({ ...v, payoutInfo: { ...v.payoutInfo, accountTitle: e.target.value } })} /></Field>
          <Field label="Account number / IBAN"><input className="input" value={v.payoutInfo.accountNumber || ""} onChange={(e) => setV({ ...v, payoutInfo: { ...v.payoutInfo, accountNumber: e.target.value } })} /></Field></div>
        <button className="btn">Save business information</button></form>
    </div>
  );
}
