import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { LayoutGrid, List, Store, Heart, ShoppingCart, GitCompare } from "lucide-react";
import useFetch from "../../hooks/useFetch";
import ProductCard from "../../components/ProductCard";
import { Spinner, Pagination, Stars, Empty, ErrorBox, Field, toast } from "../../components/ui";
import { useCart } from "../../context/CartContext";
import { useAuth } from "../../context/AuthContext";
import api, { errMsg } from "../../services/api";
import { pkr, img, fdate } from "../../utils/format";

export function Products() {
  const [sp, setSp] = useSearchParams();
  const [view, setView] = useState("grid");
  const params = Object.fromEntries(sp.entries());
  const { data, pagination, loading, error } = useFetch("/products", { ...params, limit: 12 });
  const { data: cats } = useFetch("/categories");
  const { data: brands } = useFetch("/products/brands");
  const [price, setPrice] = useState({ min: sp.get("minPrice") || "", max: sp.get("maxPrice") || "" });
  const set = (k, v) => { const n = new URLSearchParams(sp); if (v === "" || v == null || v === false) n.delete(k); else n.set(k, v); if (k !== "page") n.delete("page"); setSp(n); };
  const applyPrice = () => { const n = new URLSearchParams(sp); price.min ? n.set("minPrice", price.min) : n.delete("minPrice"); price.max ? n.set("maxPrice", price.max) : n.delete("maxPrice"); n.delete("page"); setSp(n); };

  return (
    <div className="grid md:grid-cols-[230px_1fr] gap-6">
      <aside className="card h-fit space-y-4 text-sm">
        <div className="flex justify-between"><b>Filters</b><button className="text-brand text-xs" onClick={() => { setSp({}); setPrice({ min: "", max: "" }); }}>Clear all</button></div>
        <Field label="Category"><select className="input" value={params.category || ""} onChange={(e) => set("category", e.target.value)}><option value="">All categories</option>{(cats || []).map((c) => <option key={c._id} value={c.slug}>{c.parentId ? "- " : ""}{c.name}</option>)}</select></Field>
        <Field label="Brand"><select className="input" value={params.brand || ""} onChange={(e) => set("brand", e.target.value)}><option value="">All brands</option>{(brands || []).map((b) => <option key={b}>{b}</option>)}</select></Field>
        <div><span className="text-gray-600">Price (PKR)</span>
          <div className="flex gap-2"><input className="input" type="number" min="0" placeholder="Min" value={price.min} onChange={(e) => setPrice({ ...price, min: e.target.value })} /><input className="input" type="number" min="0" placeholder="Max" value={price.max} onChange={(e) => setPrice({ ...price, max: e.target.value })} /></div>
          <button className="btn-outline mt-2 w-full" onClick={applyPrice}>Apply</button></div>
        <Field label="Minimum rating"><select className="input" value={params.rating || ""} onChange={(e) => set("rating", e.target.value)}><option value="">Any</option>{[4, 3, 2].map((r) => <option key={r} value={r}>{r}+ stars</option>)}</select></Field>
        <label className="flex items-center gap-2"><input type="checkbox" checked={params.inStock === "true"} onChange={(e) => set("inStock", e.target.checked ? "true" : "")} />In stock only</label>
        {params.shop && <button className="btn-outline w-full" onClick={() => set("shop", "")}>Remove seller filter</button>}
      </aside>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <p className="text-sm text-gray-600">{params.q ? `Results for "${params.q}" - ` : ""}{pagination?.total ?? 0} products</p>
          <div className="flex items-center gap-2">
            <select className="input !mt-0 !w-auto" value={params.sort || "newest"} onChange={(e) => set("sort", e.target.value)}>
              <option value="newest">Newest</option><option value="popular">Popularity</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="rating">Top rated</option>
            </select>
            <button className={`btn-outline ${view === "grid" ? "!border-brand" : ""}`} onClick={() => setView("grid")}><LayoutGrid size={16} /></button>
            <button className={`btn-outline ${view === "list" ? "!border-brand" : ""}`} onClick={() => setView("list")}><List size={16} /></button>
          </div>
        </div>
        <ErrorBox error={error} />
        {loading ? <Spinner /> : !data?.length ? <Empty text="No products match your filters" /> : (
          <div className={view === "grid" ? "grid grid-cols-2 lg:grid-cols-3 gap-4" : "space-y-3"}>{data.map((p) => <ProductCard key={p._id} p={p} list={view === "list"} />)}</div>
        )}
        <Pagination pagination={pagination} onPage={(p) => set("page", p)} />
      </section>
    </div>
  );
}

function Reviews({ productId }) {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const { data, pagination, reload } = useFetch("/reviews", { productId, page });
  const [f, setF] = useState({ rating: 5, comment: "" });
  const submit = async (e) => {
    e.preventDefault();
    try { await api.post("/reviews", { productId, ...f }); toast("Review submitted"); setF({ rating: 5, comment: "" }); reload(); } catch (err) { toast(errMsg(err), "error"); }
  };
  const del = async (id) => { if (!confirm("Delete your review?")) return; try { await api.delete(`/reviews/${id}`); toast("Review deleted"); reload(); } catch (err) { toast(errMsg(err), "error"); } };
  const edit = async (r) => {
    const comment = prompt("Edit your review", r.comment); if (comment == null) return;
    const rating = Number(prompt("Rating 1-5", r.rating)); if (!(rating >= 1 && rating <= 5)) return toast("Rating must be 1-5", "error");
    try { await api.put(`/reviews/${r._id}`, { comment, rating }); toast("Review updated"); reload(); } catch (err) { toast(errMsg(err), "error"); }
  };
  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold mb-4">Customer reviews</h2>
      {user?.role === "customer" && (
        <form onSubmit={submit} className="card mb-4 space-y-2">
          <p className="font-medium text-sm">Write a review (verified purchases only)</p>
          <select className="input !w-auto" value={f.rating} onChange={(e) => setF({ ...f, rating: +e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</select>
          <textarea className="input" rows={2} placeholder="Share your experience" value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} />
          <button className="btn">Submit review</button>
        </form>
      )}
      {!data?.length ? <Empty text="No reviews yet" /> : <div className="space-y-3">{data.map((r) => (
        <div key={r._id} className="card">
          <div className="flex justify-between"><div><b className="text-sm">{r.customerId?.name}</b> <span className="text-xs text-green-600">Verified purchase</span><div><Stars value={r.rating} /></div></div><span className="text-xs text-gray-400">{fdate(r.createdAt)}</span></div>
          {r.comment && <p className="text-sm mt-2">{r.comment}</p>}
          {r.sellerReply?.text && <div className="mt-2 bg-orange-50 rounded p-2 text-sm"><b>Seller reply:</b> {r.sellerReply.text}</div>}
          {user && String(user._id) === String(r.customerId?._id) && <div className="mt-2 flex gap-3 text-xs"><button className="text-brand" onClick={() => edit(r)}>Edit</button><button className="text-red-600" onClick={() => del(r._id)}>Delete</button></div>}
        </div>))}</div>}
      <Pagination pagination={pagination} onPage={setPage} />
    </section>
  );
}

export function ProductDetail() {
  const { id } = useParams();
  const { data, loading, error } = useFetch(`/products/${id}`);
  const { addToCart, wish, toggleWish, compare, toggleCompare } = useCart();
  const [qty, setQty] = useState(1);
  const [idx, setIdx] = useState(0);
  useEffect(() => { setQty(1); setIdx(0); window.scrollTo(0, 0); }, [id]);
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const { product: p, related, similar } = data;
  const price = p.discountPrice && p.discountPrice < p.price ? p.discountPrice : p.price;
  return (
    <div>
      <p className="text-sm text-gray-500 mb-3"><Link to="/" className="hover:text-brand">Home</Link> / <Link to={`/products?category=${p.categoryId?.slug}`} className="hover:text-brand">{p.categoryId?.name}</Link> / {p.name}</p>
      <div className="grid md:grid-cols-2 gap-8">
        <div>
          <div className="aspect-square bg-white rounded-xl border overflow-hidden"><img src={img(p.images?.[idx])} alt={p.name} className="w-full h-full object-cover" /></div>
          <div className="flex gap-2 mt-3 overflow-x-auto">{p.images?.map((u, i) => <button key={i} onClick={() => setIdx(i)} className={`w-16 h-16 rounded border-2 overflow-hidden shrink-0 ${i === idx ? "border-brand" : "border-transparent"}`}><img src={u} className="w-full h-full object-cover" /></button>)}</div>
        </div>
        <div>
          <h1 className="text-2xl font-bold">{p.name}</h1>
          <div className="mt-2 flex items-center gap-3"><Stars value={p.avgRating} count={p.reviewCount} />{p.brand && <span className="text-sm text-gray-500">Brand: {p.brand}</span>}</div>
          <div className="mt-4 flex items-baseline gap-3"><b className="text-3xl text-brand">{pkr(price)}</b>{price < p.price && <s className="text-gray-400">{pkr(p.price)}</s>}</div>
          <p className={`mt-2 text-sm font-medium ${p.stock > 0 ? "text-green-600" : "text-red-600"}`}>{p.stock > 0 ? (p.stock <= p.lowStockThreshold ? `Only ${p.stock} left in stock` : `In stock (${p.stock})`) : "Out of stock"}</p>
          <p className="mt-4 text-sm text-gray-700 whitespace-pre-line">{p.description}</p>
          {p.variants?.length > 0 && <div className="mt-4 space-y-1 text-sm">{p.variants.map((v) => <p key={v.name}><b>{v.name}:</b> {v.options.join(", ")}</p>)}</div>}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="flex items-center border rounded-lg bg-white"><button className="px-3 py-2" onClick={() => setQty(Math.max(1, qty - 1))}>-</button><span className="px-3 text-sm">{qty}</span><button className="px-3 py-2" onClick={() => setQty(Math.min(p.stock, qty + 1))}>+</button></div>
            <button disabled={p.stock <= 0} className="btn" onClick={() => addToCart(p._id, qty)}><ShoppingCart size={16} />Add to cart</button>
            <button className="btn-outline" onClick={() => toggleWish(p._id)}><Heart size={16} className={wish.includes(p._id) ? "fill-red-500 text-red-500" : ""} />Wishlist</button>
            <button className="btn-outline" onClick={() => toggleCompare(p._id)}><GitCompare size={16} />{compare.includes(p._id) ? "Remove compare" : "Compare"}</button>
          </div>
          {p.shopId && <Link to={`/shop/${p.shopId.slug}`} className="card mt-6 flex items-center gap-3 hover:border-brand">
            <span className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center"><Store className="text-brand" size={18} /></span>
            <div><p className="text-xs text-gray-500">Sold by</p><p className="font-medium">{p.shopId.name}</p><Stars value={p.shopId.rating} count={p.shopId.ratingCount} /></div></Link>}
        </div>
      </div>
      {p.specs?.length > 0 && <section className="mt-10"><h2 className="text-xl font-bold mb-3">Specifications</h2><div className="card p-0 overflow-hidden"><table className="w-full text-sm"><tbody>{p.specs.map((s, i) => <tr key={i} className="border-b last:border-0"><td className="px-4 py-2 bg-gray-50 w-1/3 font-medium">{s.key}</td><td className="px-4 py-2">{s.value}</td></tr>)}</tbody></table></div></section>}
      <Reviews productId={p._id} />
      {related?.length > 0 && <section className="mt-10"><h2 className="text-xl font-bold mb-4">Related products</h2><div className="grid grid-cols-2 md:grid-cols-4 gap-4">{related.map((x) => <ProductCard key={x._id} p={x} />)}</div></section>}
      {similar?.length > 0 && <section className="mt-10"><h2 className="text-xl font-bold mb-4">More from {p.brand}</h2><div className="grid grid-cols-2 md:grid-cols-4 gap-4">{similar.map((x) => <ProductCard key={x._id} p={x} />)}</div></section>}
    </div>
  );
}

export function Shops() {
  const { data, loading } = useFetch("/shops");
  if (loading) return <Spinner />;
  return (
    <div><h1 className="text-xl font-bold mb-4">All sellers</h1>
      <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">{data.map((s) => (
        <Link key={s._id} to={`/shop/${s.slug}`} className="card hover:border-brand"><div className="flex items-center gap-3"><span className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center"><Store className="text-brand" /></span><div><p className="font-medium">{s.name}</p><Stars value={s.rating} count={s.ratingCount} /></div></div><p className="text-sm text-gray-500 mt-2 line-clamp-2">{s.description}</p></Link>
      ))}</div></div>
  );
}

export function ShopPage() {
  const { slug } = useParams();
  const { data: shop, loading, error } = useFetch(`/shops/${slug}`);
  const [page, setPage] = useState(1);
  const { data: items, pagination } = useFetch("/products", { shop: shop?._id, page, limit: 12 }, !!shop);
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div>
      <div className="card p-0 overflow-hidden"><div className="h-40 bg-gradient-to-r from-charcoal to-gray-600" style={shop.banner ? { backgroundImage: `url(${shop.banner})`, backgroundSize: "cover", backgroundPosition: "center" } : {}} />
        <div className="p-4 flex items-center gap-4"><span className="w-16 h-16 rounded-full bg-orange-100 overflow-hidden flex items-center justify-center -mt-12 border-4 border-white">{shop.logo ? <img src={shop.logo} className="w-full h-full object-cover" /> : <Store className="text-brand" />}</span>
          <div><h1 className="text-xl font-bold">{shop.name}</h1><Stars value={shop.rating} count={shop.ratingCount} /><p className="text-sm text-gray-500">{shop.productCount} products {shop.address?.city && `- ${shop.address.city}`}</p></div></div>
        {shop.description && <p className="px-4 pb-4 text-sm text-gray-600">{shop.description}</p>}</div>
      <h2 className="text-lg font-bold mt-6 mb-3">Products</h2>
      {!items?.length ? <Empty text="This shop has no products yet" /> : <div className="grid grid-cols-2 md:grid-cols-4 gap-4">{items.map((p) => <ProductCard key={p._id} p={p} />)}</div>}
      <Pagination pagination={pagination} onPage={setPage} />
    </div>
  );
}

export function Compare() {
  const { compare, toggleCompare, addToCart } = useCart();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    Promise.all(compare.map((id) => api.get(`/products/${id}`).then((r) => r.data.data.product).catch(() => null))).then((r) => { setItems(r.filter(Boolean)); setLoading(false); });
  }, [compare]);
  if (loading) return <Spinner />;
  if (!items.length) return <Empty text="Add products to compare using the compare icon on any product" />;
  const keys = [...new Set(items.flatMap((p) => (p.specs || []).map((s) => s.key)))];
  const eff = (p) => (p.discountPrice && p.discountPrice < p.price ? p.discountPrice : p.price);
  const rows = [["Price", (p) => pkr(eff(p))], ["Brand", (p) => p.brand || "-"], ["Rating", (p) => <Stars value={p.avgRating} count={p.reviewCount} />], ["Availability", (p) => (p.stock > 0 ? `In stock (${p.stock})` : "Out of stock")], ["Seller", (p) => p.shopId?.name], ...keys.map((k) => [k, (p) => p.specs.find((s) => s.key === k)?.value || "-"])];
  return (
    <div><h1 className="text-xl font-bold mb-4">Compare products</h1>
      <div className="card overflow-x-auto p-0"><table className="w-full text-sm"><thead><tr><th className="p-3 w-32" />{items.map((p) => (
        <th key={p._id} className="p-3 text-left align-top min-w-[180px]"><img src={img(p.images?.[0])} className="w-24 h-24 object-cover rounded" /><Link to={`/products/${p.slug}`} className="block font-medium mt-2 hover:text-brand">{p.name}</Link>
          <div className="flex gap-2 mt-2"><button className="btn !py-1 !px-2 text-xs" onClick={() => addToCart(p._id)}>Add to cart</button><button className="btn-outline !py-1 !px-2 text-xs" onClick={() => toggleCompare(p._id)}>Remove</button></div></th>))}</tr></thead>
        <tbody>{rows.map(([l, fn]) => <tr key={l} className="border-t"><td className="p-3 font-medium bg-gray-50">{l}</td>{items.map((p) => <td key={p._id} className="p-3">{fn(p)}</td>)}</tr>)}</tbody></table></div></div>
  );
}

export function Policy() {
  const { key } = useParams();
  const { data, loading } = useFetch("/settings/public");
  const titles = { returnPolicy: "Return Policy", privacyPolicy: "Privacy Policy", terms: "Terms and Conditions" };
  if (loading) return <Spinner />;
  return <div className="card max-w-3xl mx-auto"><h1 className="text-xl font-bold mb-3">{titles[key] || "Information"}</h1><p className="whitespace-pre-line text-sm text-gray-700">{data?.[key] || "No content available."}</p></div>;
}
