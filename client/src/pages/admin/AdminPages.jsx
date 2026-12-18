import { useEffect, useState } from "react";
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import useFetch from "../../hooks/useFetch";
import { Spinner, Stat, Badge, DataTable, Pagination, Modal, Field, ImageInput, Empty, ErrorBox, Stars, act } from "../../components/ui";
import api from "../../services/api";
import { pkr, fdate, label, img } from "../../utils/format";

const COLORS = ["#f97316", "#1f2937", "#fb923c", "#6b7280", "#fdba74", "#374151", "#ea580c", "#9ca3af"];
const Box = ({ title, children, right }) => <div className="card"><div className="flex justify-between items-center mb-3"><h2 className="font-semibold">{title}</h2>{right}</div><div className="h-64">{children}</div></div>;
const Tabs = ({ value, onChange, items }) => <div className="flex flex-wrap gap-2 mb-4">{items.map(([k, l]) => <button key={k} onClick={() => onChange(k)} className={`px-3 py-1.5 rounded-lg text-sm ${value === k ? "bg-brand text-white" : "bg-white border"}`}>{l}</button>)}</div>;
const Search = ({ value, onChange, ph = "Search" }) => <input className="input !mt-0 !w-60" placeholder={ph} value={value} onChange={(e) => onChange(e.target.value)} />;

export function AdminDashboard() {
  const [period, setPeriod] = useState("monthly");
  const { data: d, loading, error } = useFetch("/admin/dashboard");
  const { data: a } = useFetch("/analytics/admin", { period });
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const refund = a?.refundStats || [];
  return (
    <div className="space-y-6"><h1 className="text-xl font-bold">Admin dashboard</h1>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat title="Customers" value={d.customers} /><Stat title="Active sellers" value={d.sellers} /><Stat title="Active shops" value={d.shops} /><Stat title="Products" value={d.products} />
        <Stat title="Total orders" value={d.orders} /><Stat title="Completed orders" value={d.completed} tone="text-green-600" /><Stat title="Marketplace sales" value={pkr(d.sales)} /><Stat title="Platform commission" value={pkr(d.commission)} tone="text-brand" />
        <Stat title="Pending seller applications" value={d.pendingSellers} tone={d.pendingSellers ? "text-red-600" : ""} /><Stat title="Pending product approvals" value={d.pendingProducts} tone={d.pendingProducts ? "text-red-600" : ""} /><Stat title="Pending payout requests" value={d.pendingPayouts} tone={d.pendingPayouts ? "text-red-600" : ""} /><Stat title="Open support tickets" value={d.openTickets} />
      </div>
      <Box title="Sales, commission and orders" right={<select className="input !w-auto !mt-0" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Annual</option></select>}>
        <ResponsiveContainer><LineChart data={a?.sales || []}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="_id" fontSize={11} /><YAxis fontSize={11} /><Tooltip formatter={(v) => pkr(v)} /><Legend /><Line dataKey="sales" stroke="#f97316" name="Sales" strokeWidth={2} /><Line dataKey="commission" stroke="#1f2937" name="Commission" strokeWidth={2} /></LineChart></ResponsiveContainer></Box>
      <div className="grid lg:grid-cols-2 gap-4">
        <Box title="Category-wise sales"><ResponsiveContainer><PieChart><Pie data={a?.categorySales || []} dataKey="sales" nameKey="name" outerRadius={90} label={(e) => e.name}>{(a?.categorySales || []).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(v) => pkr(v)} /></PieChart></ResponsiveContainer></Box>
        <Box title="Seller-wise sales"><ResponsiveContainer><BarChart data={a?.sellerWise || []}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" fontSize={10} /><YAxis fontSize={11} /><Tooltip formatter={(v) => pkr(v)} /><Legend /><Bar dataKey="sales" fill="#f97316" name="Sales" /><Bar dataKey="commission" fill="#1f2937" name="Commission" /></BarChart></ResponsiveContainer></Box>
        <Box title="Customer growth (new customers per month)"><ResponsiveContainer><BarChart data={a?.customerGrowth || []}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="_id" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip /><Bar dataKey="customers" fill="#f97316" /></BarChart></ResponsiveContainer></Box>
        <Box title="Order status statistics"><ResponsiveContainer><PieChart><Pie data={a?.orderStatus || []} dataKey="count" nameKey="_id" outerRadius={90} label={(e) => label(e._id)}>{(a?.orderStatus || []).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></Box>
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <div><h2 className="font-semibold mb-2">Top-selling products</h2><DataTable rows={a?.topProducts} columns={[{ h: "Product", r: (r) => r.name }, { h: "Units", r: (r) => r.units }, { h: "Revenue", r: (r) => pkr(r.revenue) }]} /></div>
        <div><h2 className="font-semibold mb-2">Refund and return statistics</h2><DataTable empty="No returns yet" rows={refund} columns={[{ h: "Status", r: (r) => <Badge status={r._id} /> }, { h: "Requests", r: (r) => r.count }, { h: "Refunded amount", r: (r) => pkr(r.amount) }]} /></div>
      </div>
      <div><h2 className="font-semibold mb-2">Recent activity</h2><DataTable rows={d.recent} columns={[{ h: "When", r: (r) => fdate(r.createdAt) }, { h: "User", r: (r) => r.userId ? `${r.userId.name} (${r.userId.role})` : "-" }, { h: "Action", r: (r) => r.action }]} /></div>
    </div>
  );
}

export function AdminSellers() {
  const [status, setStatus] = useState("pending");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const { data, pagination, loading, reload } = useFetch("/admin/sellers", { status, q, page });
  const [view, setView] = useState(null);
  const decide = (s, st) => {
    let reason = "";
    if (st === "rejected" || st === "suspended") { reason = prompt(`Reason for ${st === "rejected" ? "rejecting" : "suspending"} ${s.businessName}`); if (reason === null) return; }
    act(api.put(`/admin/sellers/${s._id}/status`, { status: st, reason }), `Seller ${st}`, reload);
  };
  const rate = (s) => { const v = prompt("Seller-specific commission % (leave empty to use the global rate)", s.commissionRate ?? ""); if (v !== null) act(api.put(`/admin/sellers/${s._id}/commission`, { rate: v }), "Commission updated", reload); };
  return (
    <div><h1 className="text-xl font-bold mb-4">Sellers</h1>
      <Tabs value={status} onChange={(s) => { setStatus(s); setPage(1); }} items={[["pending", "Applications"], ["approved", "Approved"], ["rejected", "Rejected"], ["suspended", "Suspended"], ["", "All"]]} />
      <div className="mb-3"><Search value={q} onChange={(v) => { setQ(v); setPage(1); }} ph="Search business name" /></div>
      {loading ? <Spinner /> : <DataTable rows={data} columns={[
        { h: "Business", r: (s) => <><b>{s.businessName}</b><p className="text-xs text-gray-500">{s.userId?.name} - {s.userId?.email}</p><p className="text-xs text-gray-500">{s.userId?.phone}</p></> },
        { h: "Status", r: (s) => <><Badge status={s.status} />{s.rejectionReason && <p className="text-xs text-red-600">{s.rejectionReason}</p>}</> },
        { h: "Performance", r: (s) => <span className="text-xs">{s.sales.orders} delivered<br />{pkr(s.sales.sales)}</span> },
        { h: "Commission", r: (s) => <button className="text-brand text-sm" onClick={() => rate(s)}>{s.commissionRate == null ? "Global" : `${s.commissionRate}%`} (edit)</button> },
        { h: "Actions", r: (s) => <div className="flex flex-wrap gap-1"><button className="btn-outline" onClick={() => setView(s)}>Documents</button>
          {s.status !== "approved" && <button className="btn !py-1" onClick={() => decide(s, "approved")}>{s.status === "suspended" ? "Reactivate" : "Approve"}</button>}
          {s.status === "pending" && <button className="btn-danger" onClick={() => decide(s, "rejected")}>Reject</button>}
          {s.status === "approved" && <button className="btn-danger" onClick={() => decide(s, "suspended")}>Suspend</button>}</div> },
      ]} />}
      <Pagination pagination={pagination} onPage={setPage} />
      <Modal open={!!view} onClose={() => setView(null)} title={view?.businessName}>
        {view && <div className="text-sm space-y-2"><p>CNIC / NTN: <b>{view.cnic || "Not provided"}</b></p><p>Shop: <b>{view.shop?.name}</b> ({view.shop?.address?.city || "-"})</p><p>Payout: {view.payoutInfo?.method || "-"} / {view.payoutInfo?.accountTitle || "-"}</p>
          <p className="font-medium">Verification documents</p>{view.documents?.length ? <div className="flex gap-2 flex-wrap">{view.documents.map((d, i) => <a key={i} href={d.url} target="_blank" rel="noreferrer"><img src={img(d.url)} className="w-28 h-28 object-cover rounded border" /></a>)}</div> : <p className="text-gray-500">No documents uploaded yet.</p>}</div>}
      </Modal>
    </div>
  );
}

export function AdminUsers() {
  const [q, setQ] = useState(""); const [role, setRole] = useState("customer"); const [status, setStatus] = useState(""); const [page, setPage] = useState(1);
  const { data, pagination, loading, reload } = useFetch("/admin/users", { q, role, status, page });
  const [detail, setDetail] = useState(null);
  return (
    <div><h1 className="text-xl font-bold mb-4">Users</h1>
      <div className="flex flex-wrap gap-2 mb-3"><Search value={q} onChange={(v) => { setQ(v); setPage(1); }} ph="Search name or email" />
        <select className="input !mt-0 !w-auto" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}><option value="customer">Customers</option><option value="seller">Seller accounts</option><option value="admin">Admins</option><option value="">All</option></select>
        <select className="input !mt-0 !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option></select></div>
      {loading ? <Spinner /> : <DataTable rows={data} columns={[
        { h: "Name", r: (u) => <><b>{u.name}</b><p className="text-xs text-gray-500">{u.email}</p></> }, { h: "Role", r: (u) => label(u.role) }, { h: "Joined", r: (u) => fdate(u.createdAt) }, { h: "Status", r: (u) => <Badge status={u.isActive ? "active" : "suspended"} /> },
        { h: "Actions", r: (u) => <div className="flex gap-2"><button className="btn-outline" onClick={async () => setDetail((await api.get(`/admin/users/${u._id}`)).data.data)}>Details</button>
          {u.role !== "admin" && <button className={u.isActive ? "btn-danger" : "btn !py-1"} onClick={() => act(api.put(`/admin/users/${u._id}/status`, { isActive: !u.isActive }), u.isActive ? "Account suspended" : "Account activated", reload)}>{u.isActive ? "Suspend" : "Activate"}</button>}</div> },
      ]} />}
      <Pagination pagination={pagination} onPage={setPage} />
      <Modal wide open={!!detail} onClose={() => setDetail(null)} title={detail?.user.name}>
        {detail && <div className="text-sm space-y-3"><p>{detail.user.email} - {detail.user.phone || "no phone"}</p><div className="grid grid-cols-2 gap-3"><Stat title="Orders" value={detail.orderCount} /><Stat title="Total spent" value={pkr(detail.spent)} /></div>
          <DataTable rows={detail.orders} empty="No orders" columns={[{ h: "Order", r: (o) => o.orderNumber }, { h: "Date", r: (o) => fdate(o.createdAt) }, { h: "Total", r: (o) => pkr(o.total) }, { h: "Status", r: (o) => <Badge status={o.status} /> }]} /></div>}
      </Modal>
    </div>
  );
}

export function AdminProducts() {
  const [status, setStatus] = useState("pending"); const [q, setQ] = useState(""); const [page, setPage] = useState(1);
  const { data, pagination, loading, reload } = useFetch("/admin/products", { status, q, page });
  const decide = (p, st) => { let reason = ""; if (st === "rejected") { reason = prompt("Reason for rejection"); if (reason === null) return; } act(api.put(`/admin/products/${p._id}/status`, { status: st, reason }), `Product ${st}`, reload); };
  const edit = async (p) => {
    const price = prompt("Price", p.price); if (price === null) return;
    const name = prompt("Name", p.name); if (name === null) return;
    act(api.put(`/admin/products/${p._id}`, { price: Number(price), name }), "Product updated", reload);
  };
  return (
    <div><h1 className="text-xl font-bold mb-4">Products</h1>
      <Tabs value={status} onChange={(s) => { setStatus(s); setPage(1); }} items={[["pending", "Pending approval"], ["approved", "Approved"], ["rejected", "Rejected"], ["", "All"]]} />
      <div className="mb-3"><Search value={q} onChange={(v) => { setQ(v); setPage(1); }} ph="Search product" /></div>
      {loading ? <Spinner /> : <DataTable rows={data} columns={[
        { h: "Product", r: (p) => <div className="flex gap-2 items-center"><img src={img(p.images?.[0])} className="w-10 h-10 rounded object-cover" /><div><p className="font-medium">{p.name}</p><p className="text-xs text-gray-500">{p.shopId?.name} - {p.categoryId?.name}</p></div></div> },
        { h: "Price", r: (p) => pkr(p.discountPrice || p.price) }, { h: "Stock", r: (p) => <span className={p.stock <= p.lowStockThreshold ? "text-red-600 font-semibold" : ""}>{p.stock}</span> },
        { h: "Status", r: (p) => <Badge status={p.status} /> }, { h: "Featured", r: (p) => (p.isFeatured ? "Yes" : "No") },
        { h: "Actions", r: (p) => <div className="flex flex-wrap gap-1">{p.status !== "approved" && <button className="btn !py-1" onClick={() => decide(p, "approved")}>Approve</button>}{p.status !== "rejected" && <button className="btn-danger" onClick={() => decide(p, "rejected")}>Reject</button>}
          <button className="btn-outline" onClick={() => act(api.put(`/admin/products/${p._id}/feature`), "Updated", reload)}>{p.isFeatured ? "Unfeature" : "Feature"}</button><button className="btn-outline" onClick={() => edit(p)}>Edit</button>
          <button className="btn-outline text-red-600" onClick={async () => { if (confirm("Delete this product permanently?")) await act(api.delete(`/admin/products/${p._id}`), "Deleted", reload); }}>Delete</button></div> },
      ]} />}
      <Pagination pagination={pagination} onPage={setPage} />
    </div>
  );
}

export function AdminCategories() {
  const { data, loading, reload } = useFetch("/admin/categories");
  const [f, setF] = useState(null);
  const save = async (e) => { e.preventDefault(); await act(f._id ? api.put(`/admin/categories/${f._id}`, f) : api.post("/admin/categories", f), "Category saved", () => { setF(null); reload(); }); };
  if (loading) return <Spinner />;
  const name = (id) => data.find((c) => c._id === id)?.name || "-";
  return (
    <div><div className="flex justify-between items-center mb-4"><h1 className="text-xl font-bold">Categories</h1><button className="btn" onClick={() => setF({ name: "", parentId: "", image: "", isActive: true })}>Add category</button></div>
      <DataTable rows={data} columns={[{ h: "Name", r: (c) => c.name }, { h: "Parent", r: (c) => (c.parentId ? name(c.parentId) : "Top level") }, { h: "Status", r: (c) => <Badge status={c.isActive ? "active" : "inactive"} /> },
        { h: "Actions", r: (c) => <div className="flex gap-2"><button className="btn-outline" onClick={() => setF({ ...c, parentId: c.parentId || "" })}>Edit</button><button className="btn-outline" onClick={() => act(api.put(`/admin/categories/${c._id}`, { isActive: !c.isActive }), "Updated", reload)}>{c.isActive ? "Deactivate" : "Activate"}</button>
          <button className="btn-outline text-red-600" onClick={async () => { if (confirm("Delete category?")) await act(api.delete(`/admin/categories/${c._id}`), "Deleted", reload); }}>Delete</button></div> }]} />
      <Modal open={!!f} onClose={() => setF(null)} title={f?._id ? "Edit category" : "New category"}>{f && <form onSubmit={save} className="space-y-3">
        <Field label="Name"><input required className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Parent category (optional)"><select className="input" value={f.parentId || ""} onChange={(e) => setF({ ...f, parentId: e.target.value })}><option value="">Top level</option>{data.filter((c) => !c.parentId && c._id !== f._id).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select></Field>
        <Field label="Image"><ImageInput value={f.image} onChange={(v) => setF({ ...f, image: v })} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} />Active</label><button className="btn">Save</button></form>}</Modal>
    </div>
  );
}

export function AdminOrders() {
  const [q, setQ] = useState(""); const [status, setStatus] = useState(""); const [page, setPage] = useState(1);
  const { data, pagination, loading, reload } = useFetch("/admin/orders", { q, status, page });
  const [tab, setTab] = useState("orders");
  const { data: pays, pagination: pp } = useFetch("/admin/payments", {}, tab === "payments");
  return (
    <div><h1 className="text-xl font-bold mb-4">Orders and payments</h1>
      <Tabs value={tab} onChange={setTab} items={[["orders", "Orders"], ["payments", "Payments"]]} />
      {tab === "orders" ? <>
        <div className="flex gap-2 mb-3"><Search value={q} onChange={(v) => { setQ(v); setPage(1); }} ph="Search order number" />
          <select className="input !mt-0 !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{["pending", "confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></div>
        {loading ? <Spinner /> : !data?.length ? <Empty text="No orders found" /> : <div className="space-y-3">{data.map((o) => (
          <div key={o._id} className="card text-sm"><div className="flex flex-wrap justify-between gap-2"><div><b>{o.orderNumber}</b> <Badge status={o.status} /><p className="text-xs text-gray-500">{o.customerId?.name} - {fdate(o.createdAt)} - {o.paymentMethod === "cod" ? "COD" : "Sandbox"} ({o.paymentStatus})</p></div><b className="text-brand">{pkr(o.total)}</b></div>
            <div className="mt-2 space-y-1">{o.subOrders.map((s) => <div key={s._id} className="flex flex-wrap justify-between items-center border-t pt-1 gap-2"><span>{s.sellerId?.businessName}: {s.items.map((i) => `${i.name} x${i.qty}`).join(", ")}</span>
              <span className="flex items-center gap-2">{pkr(s.total)} <Badge status={s.status} />{["pending", "confirmed", "processing", "packed"].includes(s.status) && <button className="btn-danger !py-0.5 text-xs" onClick={async () => { if (confirm("Cancel this seller order?")) await act(api.put(`/admin/suborders/${s._id}/cancel`), "Cancelled", reload); }}>Cancel</button>}</span></div>)}</div></div>))}</div>}
        <Pagination pagination={pagination} onPage={setPage} /></> :
        <DataTable rows={pays} columns={[{ h: "Date", r: (p) => fdate(p.createdAt) }, { h: "Order", r: (p) => p.subOrderId?.orderNumber }, { h: "Customer", r: (p) => p.customerId?.name }, { h: "Method", r: (p) => (p.method === "cod" ? "COD" : "Sandbox") }, { h: "Amount", r: (p) => pkr(p.amount) }, { h: "Status", r: (p) => <Badge status={p.status} /> }, { h: "Reference", r: (p) => p.transactionRef || "-" }]} />}
    </div>
  );
}

export function AdminReturns() {
  const [status, setStatus] = useState("requested"); const [page, setPage] = useState(1);
  const { data, pagination, loading, reload } = useFetch("/admin/returns", { status, page });
  const run = (r, action) => { if (action === "refund" && !confirm(`Refund ${pkr(r.subOrderId?.total)} to the customer?`)) return; act(api.put(`/admin/returns/${r._id}`, { action }), "Done", reload); };
  return (
    <div><h1 className="text-xl font-bold mb-4">Returns and refunds</h1>
      <Tabs value={status} onChange={(s) => { setStatus(s); setPage(1); }} items={[["requested", "Requested"], ["approved", "Seller approved"], ["refunded", "Refunded"], ["rejected", "Rejected"], ["", "All"]]} />
      {loading ? <Spinner /> : <DataTable rows={data} columns={[{ h: "Order", r: (r) => r.subOrderId?.orderNumber }, { h: "Customer", r: (r) => r.customerId?.name }, { h: "Seller", r: (r) => r.sellerId?.businessName }, { h: "Reason", r: (r) => r.reason }, { h: "Amount", r: (r) => pkr(r.subOrderId?.total) }, { h: "Status", r: (r) => <Badge status={r.status} /> },
        { h: "Action", r: (r) => ["requested", "approved"].includes(r.status) ? <div className="flex gap-2"><button className="btn !py-1" onClick={() => run(r, "refund")}>Approve refund</button><button className="btn-danger" onClick={() => run(r, "reject")}>Reject</button></div> : "-" }]} />}
      <Pagination pagination={pagination} onPage={setPage} />
    </div>
  );
}

export function AdminFinance() {
  const [tab, setTab] = useState("payouts"); const [page, setPage] = useState(1);
  const { data: com, pagination: cp } = useFetch("/admin/commissions", { page }, tab === "commissions");
  const { data: pay, pagination: pp, reload } = useFetch("/admin/payouts", { page }, tab === "payouts");
  const move = (p, status) => { const adminNote = prompt(`Note for seller (optional) - ${status}`) ?? ""; act(api.put(`/admin/payouts/${p._id}`, { status, adminNote }), `Payout ${status}`, reload); };
  const tot = (s) => com?.totals?.find((t) => t._id === s);
  return (
    <div><h1 className="text-xl font-bold mb-4">Commission and payouts</h1>
      <Tabs value={tab} onChange={(t) => { setTab(t); setPage(1); }} items={[["payouts", "Payout requests"], ["commissions", "Commission records"]]} />
      {tab === "commissions" ? <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4"><Stat title="Commission earned" value={pkr(tot("earned")?.commission)} tone="text-brand" /><Stat title="Commission pending (undelivered)" value={pkr(tot("pending")?.commission)} /><Stat title="Seller earnings (delivered)" value={pkr(tot("earned")?.sellerEarning)} /><Stat title="Reversed" value={pkr(tot("reversed")?.commission)} /></div>
        <DataTable rows={com?.items} columns={[{ h: "Date", r: (c) => fdate(c.createdAt) }, { h: "Order", r: (c) => c.subOrderId?.orderNumber }, { h: "Seller", r: (c) => c.sellerId?.businessName }, { h: "Gross", r: (c) => pkr(c.gross) }, { h: "Rate (frozen)", r: (c) => `${c.rate}%` }, { h: "Commission", r: (c) => pkr(c.commissionAmount) }, { h: "Seller earning", r: (c) => pkr(c.sellerEarning) }, { h: "Status", r: (c) => <Badge status={c.status} /> }]} />
        <Pagination pagination={cp} onPage={setPage} /></div> : <div>
        <DataTable rows={pay} columns={[{ h: "Requested", r: (p) => fdate(p.createdAt) }, { h: "Seller", r: (p) => p.sellerId?.businessName }, { h: "Amount", r: (p) => <b>{pkr(p.amount)}</b> }, { h: "Pay to", r: (p) => <span className="text-xs">{p.payoutInfo?.method}<br />{p.payoutInfo?.accountTitle}<br />{p.payoutInfo?.accountNumber}</span> }, { h: "Status", r: (p) => <Badge status={p.status} /> },
          { h: "Action", r: (p) => <div className="flex gap-1">{p.status === "pending" && <><button className="btn !py-1" onClick={() => move(p, "approved")}>Approve</button><button className="btn-danger" onClick={() => move(p, "rejected")}>Reject</button></>}{p.status === "approved" && <button className="btn !py-1" onClick={() => move(p, "paid")}>Mark paid</button>}</div> }]} />
        <Pagination pagination={pp} onPage={setPage} /></div>}
    </div>
  );
}

export function AdminCoupons() {
  const { data, loading, reload } = useFetch("/admin/coupons");
  const [f, setF] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const body = { ...f, value: Number(f.value), minPurchase: Number(f.minPurchase || 0), maxDiscount: f.maxDiscount === "" || f.maxDiscount == null ? null : Number(f.maxDiscount), usageLimit: f.usageLimit === "" || f.usageLimit == null ? null : Number(f.usageLimit), expiresAt: f.expiresAt || null };
    await act(f._id ? api.put(`/admin/coupons/${f._id}`, body) : api.post("/admin/coupons", body), "Coupon saved", () => { setF(null); reload(); });
  };
  if (loading) return <Spinner />;
  const I = (k, l, p = {}) => <Field label={l}><input className="input" value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...p} /></Field>;
  return (
    <div><div className="flex justify-between items-center mb-4"><h1 className="text-xl font-bold">Coupons</h1><button className="btn" onClick={() => setF({ code: "", type: "percent", value: "", minPurchase: 0, maxDiscount: "", usageLimit: "", expiresAt: "", isActive: true })}>New coupon</button></div>
      <DataTable rows={data} columns={[{ h: "Code", r: (c) => <b>{c.code}</b> }, { h: "Discount", r: (c) => (c.type === "percent" ? `${c.value}%` : pkr(c.value)) }, { h: "Min purchase", r: (c) => pkr(c.minPurchase) }, { h: "Max discount", r: (c) => (c.maxDiscount ? pkr(c.maxDiscount) : "-") }, { h: "Used", r: (c) => `${c.usedCount}${c.usageLimit ? ` / ${c.usageLimit}` : ""}` }, { h: "Expires", r: (c) => fdate(c.expiresAt) }, { h: "Status", r: (c) => <Badge status={c.isActive ? "active" : "inactive"} /> },
        { h: "Actions", r: (c) => <div className="flex gap-2"><button className="btn-outline" onClick={() => setF({ ...c, expiresAt: c.expiresAt ? c.expiresAt.slice(0, 10) : "" })}>Edit</button><button className="btn-outline" onClick={() => act(api.put(`/admin/coupons/${c._id}`, { isActive: !c.isActive }), "Updated", reload)}>{c.isActive ? "Deactivate" : "Activate"}</button><button className="btn-outline text-red-600" onClick={async () => { if (confirm("Delete coupon?")) await act(api.delete(`/admin/coupons/${c._id}`), "Deleted", reload); }}>Delete</button></div> }]} />
      <Modal open={!!f} onClose={() => setF(null)} title={f?._id ? "Edit coupon" : "New coupon"}>{f && <form onSubmit={save} className="space-y-3">{I("code", "Code", { required: true })}
        <Field label="Type"><select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="percent">Percentage</option><option value="fixed">Fixed amount (PKR)</option></select></Field>
        {I("value", "Value", { type: "number", min: 0, required: true })}{I("minPurchase", "Minimum purchase (PKR)", { type: "number", min: 0 })}{I("maxDiscount", "Maximum discount (PKR, optional)", { type: "number", min: 0 })}{I("usageLimit", "Usage limit (optional)", { type: "number", min: 1 })}{I("expiresAt", "Expiry date", { type: "date" })}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} />Active</label><button className="btn">Save coupon</button></form>}</Modal>
    </div>
  );
}

export function AdminReviews() {
  const [page, setPage] = useState(1);
  const { data, pagination, loading, reload } = useFetch("/admin/reviews", { page });
  if (loading) return <Spinner />;
  return (
    <div><h1 className="text-xl font-bold mb-4">Review moderation</h1>
      <DataTable rows={data} columns={[{ h: "Product", r: (r) => r.productId?.name }, { h: "Customer", r: (r) => r.customerId?.name }, { h: "Rating", r: (r) => <Stars value={r.rating} /> }, { h: "Comment", r: (r) => r.comment || "-" }, { h: "Visible", r: (r) => <Badge status={r.isHidden ? "inactive" : "active"} /> },
        { h: "Action", r: (r) => <button className="btn-outline" onClick={() => act(api.put(`/admin/reviews/${r._id}/hide`), "Updated", reload)}>{r.isHidden ? "Show" : "Hide"}</button> }]} />
      <Pagination pagination={pagination} onPage={setPage} /></div>
  );
}

export function AdminLogs() {
  const [page, setPage] = useState(1);
  const { data, pagination, loading } = useFetch("/admin/logs", { page, limit: 25 });
  if (loading) return <Spinner />;
  return (
    <div><h1 className="text-xl font-bold mb-4">Activity logs</h1>
      <DataTable rows={data} columns={[{ h: "Time", r: (l) => new Date(l.createdAt).toLocaleString() }, { h: "User", r: (l) => (l.userId ? `${l.userId.name} (${l.userId.role})` : "-") }, { h: "Action", r: (l) => l.action }, { h: "Entity", r: (l) => l.entity || "-" }, { h: "IP", r: (l) => l.ip || "-" }]} />
      <Pagination pagination={pagination} onPage={setPage} /></div>
  );
}

export function AdminSettings() {
  const { data, loading, reload } = useFetch("/admin/settings");
  const [s, setS] = useState(null);
  useEffect(() => { if (data) setS({ ...data, contact: data.contact || {}, social: data.social || {}, banners: data.banners || [] }); }, [data]);
  if (loading || !s) return <Spinner />;
  const save = async (e) => { e.preventDefault(); await act(api.put("/admin/settings", s), "Settings saved", reload); };
  const N = (k, l, p = {}) => <Field label={l}><input className="input" value={s[k] ?? ""} onChange={(e) => setS({ ...s, [k]: p.type === "number" ? Number(e.target.value) : e.target.value })} {...p} /></Field>;
  const ban = (i, k, v) => setS({ ...s, banners: s.banners.map((b, x) => (x === i ? { ...b, [k]: v } : b)) });
  return (
    <form onSubmit={save} className="space-y-4 max-w-3xl"><h1 className="text-xl font-bold">Website settings</h1>
      <div className="card grid sm:grid-cols-2 gap-3">{N("siteName", "Website name")}{N("tagline", "Tagline")}{N("commissionRate", "Global commission (%)", { type: "number", min: 0, max: 100 })}{N("shippingFee", "Shipping fee per seller order (PKR)", { type: "number", min: 0 })}{N("freeShippingThreshold", "Free shipping above (PKR)", { type: "number", min: 0 })}{N("returnWindowDays", "Return window (days)", { type: "number", min: 0 })}
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={s.requireProductApproval} onChange={(e) => setS({ ...s, requireProductApproval: e.target.checked })} />Require admin approval for new products</label></div>
      <div className="card grid sm:grid-cols-3 gap-3"><Field label="Contact email"><input className="input" value={s.contact.email || ""} onChange={(e) => setS({ ...s, contact: { ...s.contact, email: e.target.value } })} /></Field><Field label="Contact phone"><input className="input" value={s.contact.phone || ""} onChange={(e) => setS({ ...s, contact: { ...s.contact, phone: e.target.value } })} /></Field><Field label="Address"><input className="input" value={s.contact.address || ""} onChange={(e) => setS({ ...s, contact: { ...s.contact, address: e.target.value } })} /></Field>
        <Field label="Facebook URL"><input className="input" value={s.social.facebook || ""} onChange={(e) => setS({ ...s, social: { ...s.social, facebook: e.target.value } })} /></Field><Field label="Instagram URL"><input className="input" value={s.social.instagram || ""} onChange={(e) => setS({ ...s, social: { ...s.social, instagram: e.target.value } })} /></Field></div>
      <div className="card space-y-3"><div className="flex justify-between"><h2 className="font-semibold">Homepage banners</h2><button type="button" className="btn-outline" onClick={() => setS({ ...s, banners: [...s.banners, { title: "", subtitle: "", image: "", link: "/products" }] })}>Add banner</button></div>
        {s.banners.map((b, i) => <div key={i} className="border rounded-lg p-3 space-y-2"><div className="grid sm:grid-cols-3 gap-2"><Field label="Title"><input className="input" value={b.title || ""} onChange={(e) => ban(i, "title", e.target.value)} /></Field><Field label="Subtitle"><input className="input" value={b.subtitle || ""} onChange={(e) => ban(i, "subtitle", e.target.value)} /></Field><Field label="Link"><input className="input" value={b.link || ""} onChange={(e) => ban(i, "link", e.target.value)} /></Field></div>
          <ImageInput value={b.image} onChange={(v) => ban(i, "image", v)} /><button type="button" className="text-red-600 text-xs" onClick={() => setS({ ...s, banners: s.banners.filter((_, x) => x !== i) })}>Remove banner</button></div>)}</div>
      <div className="card space-y-3"><Field label="Return policy"><textarea rows={3} className="input" value={s.returnPolicy || ""} onChange={(e) => setS({ ...s, returnPolicy: e.target.value })} /></Field><Field label="Privacy policy"><textarea rows={3} className="input" value={s.privacyPolicy || ""} onChange={(e) => setS({ ...s, privacyPolicy: e.target.value })} /></Field><Field label="Terms and conditions"><textarea rows={3} className="input" value={s.terms || ""} onChange={(e) => setS({ ...s, terms: e.target.value })} /></Field></div>
      <button className="btn">Save settings</button></form>
  );
}
