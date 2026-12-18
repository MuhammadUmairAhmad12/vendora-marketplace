import { Link } from "react-router-dom";
import { Heart, ShoppingCart, GitCompare } from "lucide-react";
import { useCart } from "../context/CartContext";
import { Stars } from "./ui";
import { pkr, img } from "../utils/format";

export default function ProductCard({ p, list }) {
  const { addToCart, wish, toggleWish, compare, toggleCompare } = useCart();
  const price = p.discountPrice && p.discountPrice < p.price ? p.discountPrice : p.price;
  const off = price < p.price ? Math.round((1 - price / p.price) * 100) : 0;
  const to = `/products/${p.slug || p._id}`;
  return (
    <div className={`card p-0 overflow-hidden group ${list ? "flex" : ""}`}>
      <Link to={to} className={`relative block bg-gray-100 ${list ? "w-40 shrink-0" : "aspect-square"}`}>
        <img src={img(p.images?.[0])} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition" loading="lazy" />
        {off > 0 && <span className="absolute top-2 left-2 bg-brand text-white text-xs px-2 py-0.5 rounded">-{off}%</span>}
        {p.stock <= 0 && <span className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-xs text-center py-1">Out of stock</span>}
      </Link>
      <div className="p-3 flex-1 flex flex-col">
        <Link to={to} className="font-medium text-sm line-clamp-2 hover:text-brand">{p.name}</Link>
        {p.shopId?.name && <p className="text-xs text-gray-500 mt-0.5">{p.shopId.name}</p>}
        <div className="mt-1"><Stars value={p.avgRating} count={p.reviewCount} /></div>
        <div className="mt-1 flex items-baseline gap-2"><b className="text-brand">{pkr(price)}</b>{off > 0 && <s className="text-xs text-gray-400">{pkr(p.price)}</s>}</div>
        <div className="mt-auto pt-3 flex gap-2">
          <button disabled={p.stock <= 0} onClick={() => addToCart(p._id)} className="btn flex-1 !py-1.5"><ShoppingCart size={14} />Add</button>
          <button title="Wishlist" onClick={() => toggleWish(p._id)} className="btn-outline !px-2"><Heart size={14} className={wish.includes(p._id) ? "fill-red-500 text-red-500" : ""} /></button>
          <button title="Compare" onClick={() => toggleCompare(p._id)} className={`btn-outline !px-2 ${compare.includes(p._id) ? "!border-brand !text-brand" : ""}`}><GitCompare size={14} /></button>
        </div>
      </div>
    </div>
  );
}
