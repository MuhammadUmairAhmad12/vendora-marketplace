import mongoose from "mongoose";
import { Product, SubOrder, Order, Payment, Commission, Coupon, Payout, InventoryMovement, Review, Shop } from "../models/index.js";
import { ApiError, effectivePrice, round2 } from "../utils/helpers.js";

// Run a function inside a MongoDB transaction (needs replica set - Atlas has it)
export const runTx = async (fn) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await fn(session); });
    return result;
  } finally { await session.endSession(); }
};

// Pure pricing: groups cart lines by seller, applies coupon + shipping
export const priceCart = (lines, settings, coupon) => {
  const groups = new Map();
  for (const { product: p, qty } of lines) {
    const key = String(p.sellerId);
    const sid = p.shopId?._id ?? p.shopId;
    if (!groups.has(key)) groups.set(key, { sellerId: p.sellerId, shopId: sid, shopName: p.shopId?.name, items: [], subtotal: 0 });
    const g = groups.get(key);
    const price = effectivePrice(p);
    g.items.push({ productId: p._id, name: p.name, image: p.images?.[0] || "", price, qty, lineTotal: price * qty });
    g.subtotal += price * qty;
  }
  const arr = [...groups.values()];
  const subtotal = arr.reduce((s, g) => s + g.subtotal, 0);
  let discount = 0;
  if (coupon && subtotal > 0) {
    discount = coupon.type === "percent" ? (subtotal * coupon.value) / 100 : coupon.value;
    if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
    discount = Math.min(discount, subtotal);
  }
  let allocated = 0;
  arr.forEach((g, i) => {
    g.discount = i === arr.length - 1 ? round2(discount - allocated) : round2((discount * g.subtotal) / (subtotal || 1));
    allocated += g.discount;
    g.shippingFee = g.subtotal >= settings.freeShippingThreshold ? 0 : settings.shippingFee;
    g.total = round2(g.subtotal - g.discount + g.shippingFee);
  });
  const shippingFee = arr.reduce((s, g) => s + g.shippingFee, 0);
  return { groups: arr, subtotal, discount: round2(discount), shippingFee, total: round2(subtotal - discount + shippingFee) };
};

export const validateCoupon = async (code, userId, subtotal, session = null) => {
  const c = await Coupon.findOne({ code: String(code).toUpperCase(), isActive: true }).session(session);
  if (!c) throw new ApiError(400, "Invalid coupon code");
  if (c.expiresAt && c.expiresAt < new Date()) throw new ApiError(400, "Coupon has expired");
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) throw new ApiError(400, "Coupon usage limit reached");
  if (c.usedBy.some((u) => String(u) === String(userId))) throw new ApiError(400, "You already used this coupon");
  if (subtotal < c.minPurchase) throw new ApiError(400, `Minimum purchase Rs. ${c.minPurchase} required`);
  return c;
};

export const setStatus = (sub, status, note, session) => {
  sub.status = status;
  sub.statusHistory.push({ status, note, at: new Date() });
  return sub.save({ session });
};

const FLOW = ["pending", "confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered"];
export const syncOrder = async (orderId, session = null) => {
  const subs = await SubOrder.find({ orderId }).session(session).lean();
  const active = subs.filter((s) => s.status !== "cancelled").map((s) => s.status);
  const status = !active.length ? "cancelled" : FLOW[Math.min(...active.map((s) => { const i = FLOW.indexOf(s); return i === -1 ? FLOW.length - 1 : i; }))];
  const pays = (await Payment.find({ orderId }).session(session).lean()).filter((p) => p.status !== "failed");
  let paymentStatus = "pending";
  if (!pays.length) paymentStatus = "failed";
  else if (pays.every((p) => p.status === "paid")) paymentStatus = "paid";
  else if (pays.every((p) => p.status === "refunded")) paymentStatus = "refunded";
  await Order.updateOne({ _id: orderId }, { status, paymentStatus }, { session });
};

export const restock = async (sub, note, session) => {
  for (const it of sub.items) {
    const p = await Product.findByIdAndUpdate(it.productId, { $inc: { stock: it.qty, soldCount: -it.qty } }, { new: true, session });
    if (p) await InventoryMovement.create([{ productId: p._id, sellerId: sub.sellerId, type: "return", qty: it.qty, balanceAfter: p.stock, reason: note, refId: sub._id }], { session });
  }
};

export const cancelSubOrder = async (sub, note, session) => {
  await restock(sub, note, session);
  await Commission.updateOne({ subOrderId: sub._id }, { status: "reversed" }, { session });
  const pay = await Payment.findOne({ subOrderId: sub._id }).session(session);
  if (pay) { pay.status = pay.status === "paid" ? "refunded" : "failed"; await pay.save({ session }); }
  await setStatus(sub, "cancelled", note, session);
  await syncOrder(sub.orderId, session);
};

export const walletOf = async (sellerId) => {
  const [e] = await SubOrder.aggregate([
    { $match: { sellerId, status: "delivered" } },
    { $group: { _id: null, gross: { $sum: { $subtract: ["$subtotal", "$discount"] } }, commission: { $sum: "$commissionAmount" }, net: { $sum: "$sellerEarning" } } },
  ]);
  const p = await Payout.aggregate([{ $match: { sellerId, status: { $in: ["pending", "approved", "paid"] } } }, { $group: { _id: "$status", amount: { $sum: "$amount" } } }]);
  const got = (s) => p.find((x) => x._id === s)?.amount || 0;
  const net = e?.net || 0;
  return {
    gross: e?.gross || 0, commission: e?.commission || 0, net,
    pendingPayouts: got("pending") + got("approved"), completedPayouts: got("paid"),
    available: round2(net - got("pending") - got("approved") - got("paid")),
  };
};

export const recomputeRating = async (productId) => {
  const pid = new mongoose.Types.ObjectId(String(productId));
  const [a] = await Review.aggregate([{ $match: { productId: pid, isHidden: false } }, { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } }]);
  await Product.updateOne({ _id: pid }, { avgRating: round2(a?.avg || 0), reviewCount: a?.n || 0 });
  const p = await Product.findById(pid).select("shopId");
  if (!p) return;
  const [s] = await Product.aggregate([{ $match: { shopId: p.shopId, reviewCount: { $gt: 0 } } }, { $group: { _id: null, avg: { $avg: "$avgRating" }, n: { $sum: "$reviewCount" } } }]);
  await Shop.updateOne({ _id: p.shopId }, { rating: round2(s?.avg || 0), ratingCount: s?.n || 0 });
};
