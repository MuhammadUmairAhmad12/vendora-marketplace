import { Router } from "express";
import { User, Seller, Shop, Product, Category, Order, SubOrder, Payment, Commission, Payout, Coupon, Return, Review, ActivityLog, getSettings } from "../models/index.js";
import { protect, authorize } from "../middleware/auth.js";
import { ApiError, asyncHandler, ok, paginate, pageMeta, logActivity, notify, slug, pick, rx } from "../utils/helpers.js";
import { runTx, cancelSubOrder, restock, setStatus, syncOrder, recomputeRating } from "../services/marketplace.js";

const r = Router();
r.use(protect, authorize("admin"));
const listOf = async (Model, f, req, opts = {}) => {
  const { page, limit, skip } = paginate(req, 15);
  let q = Model.find(f).sort(opts.sort || { createdAt: -1 }).skip(skip).limit(limit);
  (opts.populate || []).forEach((p) => (q = q.populate(...p)));
  const [items, total] = await Promise.all([q.lean(), Model.countDocuments(f)]);
  return { items, meta: pageMeta(page, limit, total) };
};

r.get("/dashboard", asyncHandler(async (req, res) => {
  const [customers, sellers, shops, products, orders, completed, pendingSellers, pendingProducts, pendingPayouts, money, recent, openTickets] = await Promise.all([
    User.countDocuments({ role: "customer" }), Seller.countDocuments({ status: "approved" }), Shop.countDocuments({ isActive: true }), Product.countDocuments(),
    Order.countDocuments(), SubOrder.countDocuments({ status: "delivered" }),
    Seller.countDocuments({ status: "pending" }), Product.countDocuments({ status: "pending" }), Payout.countDocuments({ status: "pending" }),
    // AGGREGATION 1: Total Sales & Commission (excluding cancelled/refunded)
    SubOrder.aggregate([
      // $match: Filter out cancelled and refunded sub-orders
      { $match: { status: { $nin: ["cancelled", "refunded"] } } },
      // $group: Calculate total sales and commission using $sum
      { $group: { _id: null, sales: { $sum: "$total" }, commission: { $sum: "$commissionAmount" } } }
    ]),
    ActivityLog.find().sort({ createdAt: -1 }).limit(8).populate("userId", "name role").lean(),
    (await import("../models/index.js")).SupportTicket.countDocuments({ status: { $in: ["open", "in_progress"] } }),
  ]);
  ok(res, { customers, sellers, shops, products, orders, completed, pendingSellers, pendingProducts, pendingPayouts, openTickets, sales: money[0]?.sales || 0, commission: money[0]?.commission || 0, recent });
}));

// ----- users -----
r.get("/users", asyncHandler(async (req, res) => {
  const f = {};
  if (req.query.role) f.role = req.query.role;
  if (req.query.status) f.isActive = req.query.status === "active";
  if (req.query.q) f.$or = [{ name: rx(req.query.q) }, { email: rx(req.query.q) }];
  const { items, meta } = await listOf(User, f, req);
  ok(res, items, meta);
}));
r.get("/users/:id", asyncHandler(async (req, res) => {
  const u = await User.findById(req.params.id).lean();
  if (!u) throw new ApiError(404, "User not found");
  const [orders, totals] = await Promise.all([
    Order.find({ customerId: u._id }).sort({ createdAt: -1 }).limit(10).lean(),
    // AGGREGATION 2: Specific Customer Total Spending & Order Count
    Order.aggregate([
      // $match: Match non-cancelled orders for this specific customer
      { $match: { customerId: u._id, status: { $ne: "cancelled" } } },
      // $group: Sum total spent and count total orders
      { $group: { _id: null, spent: { $sum: "$total" }, count: { $sum: 1 } } }
    ]),
  ]);
  ok(res, { user: u, orders, spent: totals[0]?.spent || 0, orderCount: totals[0]?.count || 0 });
}));
r.put("/users/:id/status", asyncHandler(async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) throw new ApiError(404, "User not found");
  if (u.role === "admin") throw new ApiError(400, "Admin accounts cannot be suspended");
  u.isActive = !!req.body.isActive; await u.save();
  logActivity(req, u.isActive ? "user.activate" : "user.suspend", "User", u._id);
  ok(res, { isActive: u.isActive });
}));

// ----- sellers -----
r.get("/sellers", asyncHandler(async (req, res) => {
  const f = {};
  if (req.query.status) f.status = req.query.status;
  if (req.query.q) f.businessName = rx(req.query.q);
  const { items, meta } = await listOf(Seller, f, req, { populate: [["userId", "name email phone"]] });
  const ids = items.map((s) => s._id);
  const [shops, sales] = await Promise.all([
    Shop.find({ sellerId: { $in: ids } }).lean(),
    // AGGREGATION 3: Per-Seller Delivered Sales & Order Count
    SubOrder.aggregate([
      // $match: Filter delivered sub-orders for the listed seller IDs
      { $match: { sellerId: { $in: ids }, status: "delivered" } },
      // $group: Group by sellerId to get each seller's total sales and orders
      { $group: { _id: "$sellerId", sales: { $sum: "$total" }, orders: { $sum: 1 } } }
    ]),
  ]);
  ok(res, items.map((s) => ({ ...s, shop: shops.find((x) => String(x.sellerId) === String(s._id)), sales: sales.find((x) => String(x._id) === String(s._id)) || { sales: 0, orders: 0 } })), meta);
}));
r.put("/sellers/:id/status", asyncHandler(async (req, res) => {
  const { status, reason } = req.body;
  if (!["approved", "rejected", "suspended"].includes(status)) throw new ApiError(400, "Invalid status");
  const s = await Seller.findById(req.params.id);
  if (!s) throw new ApiError(404, "Seller not found");
  s.status = status; s.rejectionReason = status === "approved" ? undefined : reason || ""; await s.save();
  const active = status === "approved";
  await Shop.updateOne({ sellerId: s._id }, { isActive: active });
  await Product.updateMany({ sellerId: s._id }, { isActive: active });
  await notify(s.userId, `Seller account ${status}`, reason || "", "/seller", "seller");
  logActivity(req, `seller.${status}`, "Seller", s._id, { reason });
  ok(res, s);
}));
r.put("/sellers/:id/commission", asyncHandler(async (req, res) => {
  const v = req.body.rate === "" || req.body.rate == null ? null : Number(req.body.rate);
  if (v !== null && (isNaN(v) || v < 0 || v > 100)) throw new ApiError(400, "Rate must be 0-100");
  ok(res, await Seller.findByIdAndUpdate(req.params.id, { commissionRate: v }, { new: true }));
}));

// ----- products -----
r.get("/products", asyncHandler(async (req, res) => {
  const f = {};
  if (req.query.status) f.status = req.query.status;
  if (req.query.q) f.name = rx(req.query.q);
  const { items, meta } = await listOf(Product, f, req, { populate: [["shopId", "name"], ["categoryId", "name"]] });
  ok(res, items, meta);
}));
r.put("/products/:id/status", asyncHandler(async (req, res) => {
  const { status, reason } = req.body;
  if (!["approved", "rejected", "pending"].includes(status)) throw new ApiError(400, "Invalid status");
  const p = await Product.findByIdAndUpdate(req.params.id, { status, rejectionReason: status === "rejected" ? reason : undefined }, { new: true });
  if (!p) throw new ApiError(404, "Product not found");
  const s = await Seller.findById(p.sellerId);
  await notify(s.userId, `Product ${status}`, p.name + (reason ? `: ${reason}` : ""), "/seller/products", "product");
  logActivity(req, `product.${status}`, "Product", p._id);
  ok(res, p);
}));
r.put("/products/:id/feature", asyncHandler(async (req, res) => { const p = await Product.findById(req.params.id); p.isFeatured = !p.isFeatured; await p.save(); ok(res, p); }));
r.put("/products/:id", asyncHandler(async (req, res) => ok(res, await Product.findByIdAndUpdate(req.params.id, pick(req.body, ["name", "description", "brand", "price", "discountPrice", "isActive", "categoryId"]), { new: true, runValidators: true }))));
r.delete("/products/:id", asyncHandler(async (req, res) => { await Product.deleteOne({ _id: req.params.id }); logActivity(req, "product.delete", "Product", req.params.id); ok(res, { message: "Deleted" }); }));

// ----- categories -----
r.get("/categories", asyncHandler(async (req, res) => ok(res, await Category.find().sort({ name: 1 }).lean())));
r.post("/categories", asyncHandler(async (req, res) => {
  const { name, parentId, image, isActive = true } = req.body;
  if (!name) throw new ApiError(400, "Name is required");
  ok(res, await Category.create({ name, slug: slug(name), parentId: parentId || null, image, isActive }), {}, 201);
}));
r.put("/categories/:id", asyncHandler(async (req, res) => {
  const b = pick(req.body, ["name", "parentId", "image", "isActive"]);
  if (b.name) b.slug = slug(b.name);
  if (b.parentId === "") b.parentId = null;
  if (String(b.parentId) === req.params.id) throw new ApiError(400, "A category cannot be its own parent");
  ok(res, await Category.findByIdAndUpdate(req.params.id, b, { new: true, runValidators: true }));
}));
r.delete("/categories/:id", asyncHandler(async (req, res) => {
  if (await Product.exists({ categoryId: req.params.id })) throw new ApiError(400, "Category has products. Deactivate it instead.");
  if (await Category.exists({ parentId: req.params.id })) throw new ApiError(400, "Category has subcategories");
  await Category.deleteOne({ _id: req.params.id });
  ok(res, { message: "Deleted" });
}));

// ----- orders -----
r.get("/orders", asyncHandler(async (req, res) => {
  const f = {};
  if (req.query.status) f.status = req.query.status;
  if (req.query.q) f.orderNumber = rx(req.query.q);
  const { items, meta } = await listOf(Order, f, req, { populate: [["customerId", "name email"]] });
  const subs = await SubOrder.find({ orderId: { $in: items.map((o) => o._id) } }).populate("sellerId", "businessName").lean();
  ok(res, items.map((o) => ({ ...o, subOrders: subs.filter((s) => String(s.orderId) === String(o._id)) })), meta);
}));
r.put("/suborders/:id/cancel", asyncHandler(async (req, res) => {
  await runTx(async (session) => {
    const sub = await SubOrder.findById(req.params.id).session(session);
    if (!sub || !["pending", "confirmed", "processing", "packed"].includes(sub.status)) throw new ApiError(400, "This order cannot be cancelled");
    await cancelSubOrder(sub, "Cancelled by admin", session);
    await notify(sub.customerId, "Order cancelled", sub.orderNumber, `/orders/${sub.orderId}`, "order", { session });
  });
  logActivity(req, "order.cancel", "SubOrder", req.params.id);
  ok(res, { message: "Cancelled" });
}));
r.get("/payments", asyncHandler(async (req, res) => {
  const f = req.query.status ? { status: req.query.status } : {};
  const { items, meta } = await listOf(Payment, f, req, { populate: [["customerId", "name"], ["subOrderId", "orderNumber"]] });
  ok(res, items, meta);
}));

// ----- returns & refunds -----
r.get("/returns", asyncHandler(async (req, res) => {
  const f = req.query.status ? { status: req.query.status } : {};
  const { items, meta } = await listOf(Return, f, req, { populate: [["customerId", "name"], ["sellerId", "businessName"], ["subOrderId", "orderNumber total"]] });
  ok(res, items, meta);
}));
r.put("/returns/:id", asyncHandler(async (req, res) => {
  const { action } = req.body;
  await runTx(async (session) => {
    const ret = await Return.findById(req.params.id).session(session);
    if (!ret || !["requested", "approved"].includes(ret.status)) throw new ApiError(400, "Return cannot be processed");
    const sub = await SubOrder.findById(ret.subOrderId).session(session);
    if (action === "refund") {
      ret.status = "refunded"; ret.refundAmount = sub.total; await ret.save({ session });
      await restock(sub, `Refund ${sub.orderNumber}`, session);
      await Commission.updateOne({ subOrderId: sub._id }, { status: "reversed" }, { session });
      await Payment.updateOne({ subOrderId: sub._id }, { status: "refunded" }, { session });
      await setStatus(sub, "refunded", "Refund approved by admin", session);
      await syncOrder(sub.orderId, session);
      await notify(sub.customerId, "Refund approved", `${sub.orderNumber}: Rs. ${sub.total}`, `/orders/${sub.orderId}`, "return", { session });
    } else if (action === "reject") {
      ret.status = "rejected"; await ret.save({ session });
      await setStatus(sub, "delivered", "Return rejected by admin", session);
      await notify(sub.customerId, "Return rejected", sub.orderNumber, `/orders/${sub.orderId}`, "return", { session });
    } else throw new ApiError(400, "Invalid action");
  });
  logActivity(req, `return.${action}`, "Return", req.params.id);
  ok(res, { message: "Done" });
}));

// ----- commissions + payouts -----
r.get("/commissions", asyncHandler(async (req, res) => {
  const [list, totals] = await Promise.all([
    listOf(Commission, {}, req, { populate: [["sellerId", "businessName"], ["subOrderId", "orderNumber"]] }),
    // AGGREGATION 4: Commission Totals Grouped by Status
    Commission.aggregate([
      // $group: Group commissions by status and sum commissionAmount, sellerEarning, and count
      { $group: { _id: "$status", commission: { $sum: "$commissionAmount" }, sellerEarning: { $sum: "$sellerEarning" }, count: { $sum: 1 } } }
    ]),
  ]);
  ok(res, { items: list.items, totals }, list.meta);
}));
r.get("/payouts", asyncHandler(async (req, res) => {
  const f = req.query.status ? { status: req.query.status } : {};
  const { items, meta } = await listOf(Payout, f, req, { populate: [["sellerId", "businessName"]] });
  ok(res, items, meta);
}));
r.put("/payouts/:id", asyncHandler(async (req, res) => {
  const { status, adminNote } = req.body;
  const p = await Payout.findById(req.params.id);
  if (!p) throw new ApiError(404, "Payout not found");
  const allowed = { pending: ["approved", "rejected"], approved: ["paid", "rejected"] };
  if (!(allowed[p.status] || []).includes(status)) throw new ApiError(400, `Cannot change ${p.status} to ${status}`);
  p.status = status; p.adminNote = adminNote; p.processedAt = new Date(); await p.save();
  const s = await Seller.findById(p.sellerId);
  await notify(s.userId, `Payout ${status}`, `Rs. ${p.amount}`, "/seller/payouts", "payout");
  logActivity(req, `payout.${status}`, "Payout", p._id);
  ok(res, p);
}));

// ----- coupons -----
const CF = ["code", "type", "value", "minPurchase", "maxDiscount", "expiresAt", "usageLimit", "isActive"];
r.get("/coupons", asyncHandler(async (req, res) => ok(res, await Coupon.find().sort({ createdAt: -1 }).select("-usedBy").lean())));
r.post("/coupons", asyncHandler(async (req, res) => ok(res, await Coupon.create(pick(req.body, CF)), {}, 201)));
r.put("/coupons/:id", asyncHandler(async (req, res) => ok(res, await Coupon.findByIdAndUpdate(req.params.id, pick(req.body, CF), { new: true, runValidators: true }))));
r.delete("/coupons/:id", asyncHandler(async (req, res) => { await Coupon.deleteOne({ _id: req.params.id }); ok(res, { message: "Deleted" }); }));

// ----- reviews moderation -----
r.get("/reviews", asyncHandler(async (req, res) => {
  const { items, meta } = await listOf(Review, {}, req, { populate: [["customerId", "name"], ["productId", "name"]] });
  ok(res, items, meta);
}));
r.put("/reviews/:id/hide", asyncHandler(async (req, res) => {
  const rv = await Review.findById(req.params.id);
  rv.isHidden = !rv.isHidden; await rv.save(); await recomputeRating(rv.productId);
  ok(res, rv);
}));

// ----- settings + logs -----
r.get("/settings", asyncHandler(async (req, res) => ok(res, await getSettings())));
r.put("/settings", asyncHandler(async (req, res) => {
  const s = await getSettings();
  Object.assign(s, pick(req.body, ["siteName", "tagline", "commissionRate", "shippingFee", "freeShippingThreshold", "requireProductApproval", "returnWindowDays", "contact", "social", "banners", "returnPolicy", "privacyPolicy", "terms"]));
  await s.save();
  logActivity(req, "settings.update", "Setting", s._id);
  ok(res, s);
}));
r.get("/logs", asyncHandler(async (req, res) => {
  const { items, meta } = await listOf(ActivityLog, {}, req, { populate: [["userId", "name role"]] });
  ok(res, items, meta);
}));

export default r;