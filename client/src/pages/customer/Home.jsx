import { useState } from "react";
import { Link } from "react-router-dom";
import { Truck, ShieldCheck, Headphones, Store } from "lucide-react";
import useFetch from "../../hooks/useFetch";
import ProductCard from "../../components/ProductCard";
import { Spinner, Stars, toast } from "../../components/ui";
import api, { errMsg } from "../../services/api";
import { img } from "../../utils/format";

const Section = ({ title, to, items }) => items?.length ? (
  <section className="mt-10">
    <div className="flex items-end justify-between mb-4"><h2 className="text-xl font-bold">{title}</h2>{to && <Link to={to} className="text-sm text-brand font-medium">View all</Link>}</div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">{items.map((p) => <ProductCard key={p._id} p={p} />)}</div>
  </section>
) : null;

export default function Home() {
  const { data, loading } = useFetch("/products/home");
  const { data: cats } = useFetch("/categories");
  const { data: site } = useFetch("/settings/public");
  const [email, setEmail] = useState("");
  const b = site?.banners?.[0];
  const roots = (cats || []).filter((c) => !c.parentId);
  const subscribe = async (e) => {
    e.preventDefault();
    try { await api.post("/settings/newsletter", { email }); toast("Subscribed to the newsletter"); setEmail(""); } catch (err) { toast(errMsg(err), "error"); }
  };
  return (
    <div>
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-charcoal to-gray-700 text-white min-h-[260px] flex items-center">
        {b?.image && <img src={b.image} alt="" className="absolute inset-0 w-full h-full object-cover opacity-30" />}
        <div className="relative p-8 md:p-12 max-w-xl">
          <p className="text-brand font-semibold">{site?.tagline || "Shop Smart. Sell More."}</p>
          <h1 className="text-3xl md:text-4xl font-bold mt-2">{b?.title || "Pakistan's multi-vendor marketplace"}</h1>
          <p className="mt-3 text-gray-200">{b?.subtitle || "Thousands of products from trusted independent sellers."}</p>
          <div className="mt-5 flex gap-3"><Link to={b?.link || "/products"} className="btn">Shop now</Link><Link to="/register" className="btn-outline !bg-transparent !text-white !border-white">Sell on VENDORA</Link></div>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-3 mt-6 text-sm">
        {[[Truck, "Nationwide delivery", "Cash on delivery available"], [ShieldCheck, "Verified sellers", "Every seller is approved by admin"], [Headphones, "Support tickets", "We respond to every ticket"]].map(([I, t, s]) => (
          <div key={t} className="card flex items-center gap-3"><I className="text-brand" /><div><p className="font-medium">{t}</p><p className="text-gray-500 text-xs">{s}</p></div></div>
        ))}
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-bold mb-4">Shop by category</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {roots.map((c) => <Link key={c._id} to={`/products?category=${c.slug}`} className="card text-center font-medium text-sm hover:border-brand hover:text-brand">{c.name}</Link>)}
        </div>
      </section>

      {loading ? <Spinner /> : data && <>
        <Section title="Trending products" to="/products?sort=popular" items={data.trending} />
        <Section title="Special discounts" to="/products" items={data.deals} />
        <Section title="New arrivals" to="/products?sort=newest" items={data.newArrivals} />
        <Section title="Best sellers" to="/products?sort=popular" items={data.bestSelling} />
        <Section title="Recommended for you" to="/products?featured=true" items={data.featured} />
        {data.shops?.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-bold mb-4">Featured sellers</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {data.shops.map((s) => (
                <Link key={s._id} to={`/shop/${s.slug}`} className="card flex items-center gap-3 hover:border-brand">
                  {s.logo ? <img src={img(s.logo)} className="w-12 h-12 rounded-full object-cover" /> : <span className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center"><Store className="text-brand" /></span>}
                  <div><p className="font-medium">{s.name}</p><Stars value={s.rating} count={s.ratingCount} /></div>
                </Link>
              ))}
            </div>
          </section>
        )}
        {data.testimonials?.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-bold mb-4">What customers say</h2>
            <div className="grid md:grid-cols-3 gap-4">
              {data.testimonials.map((t) => <div key={t._id} className="card"><Stars value={t.rating} /><p className="text-sm mt-2">"{t.comment}"</p><p className="text-xs text-gray-500 mt-2">{t.customerId?.name} on {t.productId?.name}</p></div>)}
            </div>
          </section>
        )}
      </>}

      <section className="mt-10 card bg-orange-50 border-orange-100 text-center py-8">
        <h2 className="text-xl font-bold">Join our newsletter</h2><p className="text-sm text-gray-600">Deals and new arrivals, straight to your inbox.</p>
        <form onSubmit={subscribe} className="mt-4 flex gap-2 max-w-md mx-auto"><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email" className="input !mt-0" /><button className="btn">Subscribe</button></form>
      </section>
    </div>
  );
}
