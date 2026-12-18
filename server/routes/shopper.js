import { Router } from "express";
import mongoose from "mongoose";
import { Cart, Wishlist, Address, Notification, SupportTicket, Product, User, getSettings } from "../models/index.js";
import { protect, authorize } from "../middleware/auth.js";
import { ApiError, asyncHandler, ok, paginate, pageMeta, notify, effectivePrice, pick } from "../utils/helpers.js";
import { priceCart, validateCoupon } from "../services/marketplace.js";

// ---------- CART ----------
export const cartRouter = Router();
cartRouter.use(protect, authorize("customer"));

const buildCart = async (userId) => {
  const settings = await getSettings();
  const cart = await Cart.findOne({ userId }).lean();
  const items = cart?.items || [];
  const prods = await Product.find({ _id: { $in: items.map((i) => i.productId) } }).populate("shopId", "name slug").lean();
  const map = new Map(prods.map((p) => [String(p._id), p]));
  const lines = items.map((i) => ({ product: map.get(String(i.productId)), qty: i.qty })).filter((l) => l.product && l.product.status === "approved" && l.product.isActive);
  let coupon = null, couponError = null;
  const base = priceCart(lines, settings, null);
  if (cart?.couponCode) { try { coupon = await validateCoupon(cart.couponCode, userId, base.subtotal); } catch (e) { couponError = e.message; } }
  const priced = priceCart(lines, settings, coupon);
  return {
    ...priced,
    items: lines.map((l) => ({
      product: { _id: l.product._id, name: l.product.name, slug: l.product.slug, image: l.product.images?.[0], stock: l.product.stock, shopName: l.product.shopId?.name },
      qty: l.qty, price: effectivePrice(l.product), lineTotal: effectivePrice(l.product) * l.qty,
    })),
    couponCode: coupon ? coupon.code : null, couponError,
  };
};

cartRouter.get("/", asyncHandler(async (req, res) => ok(res, await buildCart(req.user._id))));

cartRouter.post("/", asyncHandler(async (req, res) => {
  const { productId } = req.body; const n = parseInt(req.body.qty ?? 1);
  if (!mongoose.isValidObjectId(productId) || !(n > 0)) throw new ApiError(400, "Invalid product or quantity");
  const p = await Product.findOne({ _id: productId, status: "approved", isActive: true });
  if (!p) throw new ApiError(404, "Product not available");
  const cart = (await Cart.findOne({ userId: req.user._id })) || new Cart({ userId: req.user._id, items: [] });
  const ex = cart.items.find((i) => String(i.productId) === String(productId));
  const newQty = (ex?.qty || 0) + n;
  if (newQty > p.stock) throw new ApiError(400, `Only ${p.stock} in stock`);
  if (ex) ex.qty = newQty; else cart.items.push({ productId, qty: n });
  await cart.save();
  ok(res, await buildCart(req.user._id));
}));

cartRouter.post("/coupon", asyncHandler(async (req, res) => {
  const cart = await Cart.findOne({ userId: req.user._id });
  if (!cart || !cart.items.length) throw new ApiError(400, "Cart is empty");
  const summary = await buildCart(req.user._id);
  await validateCoupon(req.body.code || "", req.user._id, summary.subtotal);
  cart.couponCode = String(req.body.code).toUpperCase();
  await cart.save();
  ok(res, await buildCart(req.user._id));
}));
cartRouter.delete("/coupon", asyncHandler(async (req, res) => {
  await Cart.updateOne({ userId: req.user._id }, { $unset: { couponCode: 1 } });
  ok(res, await buildCart(req.user._id));
}));

cartRouter.put("/:productId", asyncHandler(async (req, res) => {
  const qty = parseInt(req.body.qty);
  const cart = await Cart.findOne({ userId: req.user._id });
  const it = cart?.items.find((i) => String(i.productId) === req.params.productId);
  if (!it) throw new ApiError(404, "Item not in cart");
  if (qty <= 0) cart.items = cart.items.filter((i) => i !== it);
  else {
    const p = await Product.findById(req.params.productId);
    if (!p || qty > p.stock) throw new ApiError(400, `Only ${p?.stock ?? 0} in stock`);
    it.qty = qty;
  }
  await cart.save();
  ok(res, await buildCart(req.user._id));
}));
cartRouter.delete("/:productId", asyncHandler(async (req, res) => {
  await Cart.updateOne({ userId: req.user._id }, { $pull: { items: { productId: req.params.productId } } });
  ok(res, await buildCart(req.user._id));
}));

// ---------- WISHLIST ----------
export const wishlistRouter = Router();
wishlistRouter.use(protect, authorize("customer"));
wishlistRouter.get("/", asyncHandler(async (req, res) => {
  const w = await Wishlist.findOne({ userId: req.user._id }).populate({ path: "products", match: { status: "approved", isActive: true }, populate: { path: "shopId", select: "name slug" } }).lean();
  ok(res, w?.products || []);
}));
wishlistRouter.post("/:productId", asyncHandler(async (req, res) => {
  const { productId } = req.params;
  if (!(await Product.exists({ _id: productId }))) throw new ApiError(404, "Product not found");
  const has = await Wishlist.exists({ userId: req.user._id, products: productId });
  if (has) await Wishlist.updateOne({ userId: req.user._id }, { $pull: { products: productId } });
  else await Wishlist.updateOne({ userId: req.user._id }, { $addToSet: { products: productId } }, { upsert: true });
  ok(res, { added: !has });
}));

// ---------- ADDRESSES ----------
export const addressRouter = Router();
addressRouter.use(protect);
const AF = ["label", "fullName", "phone", "street", "city", "province", "postalCode", "isDefault"];
addressRouter.get("/", asyncHandler(async (req, res) => ok(res, await Address.find({ userId: req.user._id }).sort({ isDefault: -1, createdAt: -1 }).lean())));
addressRouter.post("/", asyncHandler(async (req, res) => {
  const body = pick(req.body, AF);
  if (body.isDefault) await Address.updateMany({ userId: req.user._id }, { isDefault: false });
  ok(res, await Address.create({ ...body, userId: req.user._id }), {}, 201);
}));
addressRouter.put("/:id", asyncHandler(async (req, res) => {
  const body = pick(req.body, AF);
  if (body.isDefault) await Address.updateMany({ userId: req.user._id }, { isDefault: false });
  const a = await Address.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, body, { new: true, runValidators: true });
  if (!a) throw new ApiError(404, "Address not found");
  ok(res, a);
}));
addressRouter.delete("/:id", asyncHandler(async (req, res) => {
  await Address.deleteOne({ _id: req.params.id, userId: req.user._id });
  ok(res, { message: "Deleted" });
}));

// ---------- NOTIFICATIONS ----------
export const notificationRouter = Router();
notificationRouter.use(protect);
notificationRouter.get("/", asyncHandler(async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(30).lean(),
    Notification.countDocuments({ userId: req.user._id, isRead: false }),
  ]);
  ok(res, { items, unread });
}));
notificationRouter.put("/read-all", asyncHandler(async (req, res) => { await Notification.updateMany({ userId: req.user._id, isRead: false }, { isRead: true }); ok(res, { message: "ok" }); }));
notificationRouter.put("/:id/read", asyncHandler(async (req, res) => { await Notification.updateOne({ _id: req.params.id, userId: req.user._id }, { isRead: true }); ok(res, { message: "ok" }); }));

// ---------- SUPPORT TICKETS ----------
export const supportRouter = Router();
supportRouter.use(protect);
supportRouter.get("/", asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req, 15);
  const f = req.user.role === "admin" ? {} : { userId: req.user._id };
  if (req.query.status) f.status = req.query.status;
  const [items, total] = await Promise.all([
    SupportTicket.find(f).sort({ updatedAt: -1 }).skip(skip).limit(limit).populate("userId", "name email role").lean(),
    SupportTicket.countDocuments(f),
  ]);
  ok(res, items, pageMeta(page, limit, total));
}));
supportRouter.post("/", asyncHandler(async (req, res) => {
  const { subject, message } = req.body;
  if (!subject || !message) throw new ApiError(400, "Subject and message are required");
  const t = await SupportTicket.create({ userId: req.user._id, role: req.user.role, subject, messages: [{ senderId: req.user._id, senderRole: req.user.role, text: message }] });
  const admins = await User.find({ role: "admin" }).select("_id").lean();
  for (const a of admins) await notify(a._id, "New support ticket", subject, "/admin/support", "support");
  ok(res, t, {}, 201);
}));
const loadTicket = async (req) => {
  const t = await SupportTicket.findById(req.params.id).populate("userId", "name email role");
  if (!t || (req.user.role !== "admin" && String(t.userId._id) !== String(req.user._id))) throw new ApiError(404, "Ticket not found");
  return t;
};
supportRouter.get("/:id", asyncHandler(async (req, res) => ok(res, await loadTicket(req))));
supportRouter.post("/:id/messages", asyncHandler(async (req, res) => {
  const t = await loadTicket(req);
  if (!req.body.text) throw new ApiError(400, "Message is required");
  t.messages.push({ senderId: req.user._id, senderRole: req.user.role, text: req.body.text });
  if (req.user.role === "admin" && t.status === "open") t.status = "in_progress";
  if (req.user.role !== "admin" && ["resolved", "closed"].includes(t.status)) t.status = "open";
  await t.save();
  if (req.user.role === "admin") await notify(t.userId._id, "Support reply", t.subject, req.baseUrl.includes("support") ? "" : "", "support");
  ok(res, t);
}));
supportRouter.put("/:id/status", asyncHandler(async (req, res) => {
  if (req.user.role !== "admin") throw new ApiError(403, "Access denied");
  const t = await SupportTicket.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
  ok(res, t);
}));
