import { Router } from "express";
import mongoose from "mongoose";
import { Product, Shop, SubOrder, Payment, Commission, Payout, Review, Return, InventoryMovement, Seller, User, getSettings } from "../models/index.js";
import { sellerOnly } from "../middleware/auth.js";
import { ApiError, asyncHandler, ok, paginate, pageMeta, notify, logActivity, slugify, pick, rx } from "../utils/helpers.js";
import { runTx, cancelSubOrder, setStatus, syncOrder, walletOf } from "../services/marketplace.js";

const r = Router();
r.use(sellerOnly);
const NEXT = { pending: ["confirmed", "cancelled"], confirmed: ["processing", "cancelled"], processing: ["packed"], packed: ["shipped"], shipped: ["out_for_delivery", "delivered"], out_for_delivery: ["delivered"] };

r.get("/dashboard", asyncHandler(async (req, res) => {
  const sid = req.seller._id;
  const live = { sellerId: sid, status: { $nin: ["cancelled", "refunded"] } };
  const [products, stock, byStatus, monthly, top, recent, wallet] = await Promise.all([
    Product.countDocuments({ sellerId: sid }),
    Product.aggregate([{ $match: { sellerId: sid } }, { $group: { _id: null, stock: { $sum: "$stock" }, low: { $sum: { $cond: [{ $lte: ["$stock", "$lowStockThreshold"] }, 1, 0] } } } }]),
    SubOrder.aggregate([{ $match: { sellerId: sid } }, { $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$total" } } }]),
    SubOrder.aggregate([{ $match: live }, { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, sales: { $sum: "$total" }, earnings: { $sum: "$sellerEarning" }, orders: { $sum: 1 } } }, { $sort: { _id: 1 } }, { $limit: 12 }]),
    SubOrder.aggregate([{ $match: live }, { $unwind: "$items" }, { $group: { _id: "$items.productId", name: { $first: "$items.name" }, units: { $sum: "$items.qty" }, revenue: { $sum: "$items.lineTotal" } } }, { $sort: { units: -1 } }, { $limit: 5 }]),
    SubOrder.find({ sellerId: sid }).sort({ createdAt: -1 }).limit(6).lean(),
    walletOf(sid),
  ]);
  const c = (...s) => byStatus.filter((x) => s.includes(x._id)).reduce((a, x) => a + x.count, 0);
  const totalSales = byStatus.filter((x) => !["cancelled", "refunded"].includes(x._id)).reduce((a, x) => a + x.amount, 0);
  ok(res, {
    products, totalStock: stock[0]?.stock || 0, lowStock: stock[0]?.low || 0,
    totalOrders: byStatus.reduce((a, x) => a + x.count, 0), pending: c("pending"), processing: c("confirmed", "processing", "packed", "shipped", "out_for_delivery"), completed: c("delivered"),
    totalSales, wallet, monthly, top, recent,
  });
}));

// ----- shop + verification -----
r.get("/shop", asyncHandler(async (req, res) => ok(res, await Shop.findOne({ sellerId: req.seller._id }).lean())));
r.put("/shop", asyncHandler(async (req, res) => {
  const s = await Shop.findOneAndUpdate({ sellerId: req.seller._id }, pick(req.body, ["name", "description", "logo", "banner", "contact", "address", "isActive"]), { new: true, runValidators: true });
  ok(res, s);
}));
r.put("/profile", asyncHandler(async (req, res) => {
  Object.assign(req.seller, pick(req.body, ["businessName", "cnic", "documents", "payoutInfo"]));
  if (req.seller.status === "rejected") req.seller.status = "pending";
  await req.seller.save();
  ok(res, req.seller);
}));

// ----- products -----
const PF = ["name", "description", "brand", "categoryId", "images", "specs", "variants", "price", "discountPrice", "lowStockThreshold", "isActive"];
r.get("/products", asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req, 10);
  const f = { sellerId: req.seller._id };
  if (req.query.status) f.status = req.query.status;
  if (req.query.q) f.name = rx(req.query.q);
  if (req.query.low === "true") f.$expr = { $lte: ["$stock", "$lowStockThreshold"] };
  const [items, total] = await Promise.all([Product.find(f).populate("categoryId", "name").sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), Product.countDocuments(f)]);
  ok(res, items, pageMeta(page, limit, total));
}));
r.post("/products", asyncHandler(async (req, res) => {
  if (req.seller.status !== "approved") throw new ApiError(403, "Your seller account must be approved before adding products");
  const settings = await getSettings();
  const shop = await Shop.findOne({ sellerId: req.seller._id });
  const stock = Math.max(parseInt(req.body.stock) || 0, 0);
  const p = await Product.create({ ...pick(req.body, PF), stock, sellerId: req.seller._id, shopId: shop._id, slug: slugify(req.body.name || "product"), status: settings.requireProductApproval ? "pending" : "approved" });
  if (stock > 0) await InventoryMovement.create({ productId: p._id, sellerId: req.seller._id, type: "in", qty: stock, balanceAfter: stock, reason: "Initial stock" });
  logActivity(req, "product.create", "Product", p._id);
  ok(res, p, {}, 201);
}));
r.put("/products/:id", asyncHandler(async (req, res) => {
  const p = await Product.findOne({ _id: req.params.id, sellerId: req.seller._id });
  if (!p) throw new ApiError(404, "Product not found");
  const body = pick(req.body, PF);
  const major = ["name", "description", "images", "categoryId"].some((k) => body[k] !== undefined && JSON.stringify(body[k]) !== JSON.stringify(p[k]));
  Object.assign(p, body);
  if (major && p.status === "approved" && (await getSettings()).requireProductApproval) p.status = "pending";
  await p.save();
  ok(res, p);
}));
r.delete("/products/:id", asyncHandler(async (req, res) => {
  const p = await Product.findOne({ _id: req.params.id, sellerId: req.seller._id });
  if (!p) throw new ApiError(404, "Product not found");
  if (await SubOrder.exists({ "items.productId": p._id })) throw new ApiError(400, "This product has orders. Deactivate it instead of deleting.");
  await p.deleteOne();
  ok(res, { message: "Deleted" });
}));
// atomic stock in/out
r.post("/products/:id/stock", asyncHandler(async (req, res) => {
  const { type, reason = "" } = req.body; const qty = parseInt(req.body.qty);
  if (!["in", "out"].includes(type) || !(qty > 0)) throw new ApiError(400, "Choose in/out and a positive quantity");
  const f = { _id: req.params.id, sellerId: req.seller._id };
  if (type === "out") f.stock = { $gte: qty };
  const p = await Product.findOneAndUpdate(f, { $inc: { stock: type === "in" ? qty : -qty } }, { new: true });
  if (!p) throw new ApiError(400, "Product not found or insufficient stock");
  await InventoryMovement.create({ productId: p._id, sellerId: req.seller._id, type, qty: type === "in" ? qty : -qty, balanceAfter: p.stock, reason: reason || (type === "in" ? "Stock added" : "Stock removed") });
  ok(res, p);
}));
r.get("/inventory", asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req, 15);
  const f = { sellerId: req.seller._id };
  const [items, total] = await Promise.all([InventoryMovement.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("productId", "name").lean(), InventoryMovement.countDocuments(f)]);
  ok(res, items, pageMeta(page, limit, total));
}));

// ----- orders -----
r.get("/orders", asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req, 10);
  const f = { sellerId: req.seller._id };
  if (req.query.status) f.status = req.query.status;
  const [items, total] = await Promise.all([
    SubOrder.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("orderId", "shippingAddress paymentMethod").lean(),
    SubOrder.countDocuments(f),
  ]);
  ok(res, items.map((s) => ({ ...s, next: NEXT[s.status] || [] })), pageMeta(page, limit, total));
}));
r.put("/orders/:id/status", asyncHandler(async (req, res) => {
  const { status, courier, trackingNumber, note } = req.body;
  await runTx(async (session) => {
    const sub = await SubOrder.findOne({ _id: req.params.id, sellerId: req.seller._id }).session(session);
    if (!sub) throw new ApiError(404, "Order not found");
    if (!(NEXT[sub.status] || []).includes(status)) throw new ApiError(400, `Cannot change status from ${sub.status} to ${status}`);
    if (status === "cancelled") await cancelSubOrder(sub, note || "Rejected by seller", session);
    else {
      if (status === "shipped") { if (!courier || !trackingNumber) throw new ApiError(400, "Courier and tracking number are required"); sub.shipping = { courier, trackingNumber }; }
      await setStatus(sub, status, note, session);
      if (status === "delivered") {
        await Payment.updateOne({ subOrderId: sub._id, method: "cod", status: "pending" }, { status: "paid", paidAt: new Date(), transactionRef: "COD-" + sub.orderNumber }, { session });
        await Commission.updateOne({ subOrderId: sub._id, status: "pending" }, { status: "earned" }, { session });
      }
      await syncOrder(sub.orderId, session);
    }
    await notify(sub.customerId, "Order update", `${sub.orderNumber} is now ${status.replace(/_/g, " ")}`, `/orders/${sub.orderId}`, "order", { session });
  });
  ok(res, { message: "Status updated" });
}));

// ----- returns -----
r.get("/returns", asyncHandler(async (req, res) => ok(res, await Return.find({ sellerId: req.seller._id }).sort({ createdAt: -1 }).populate("subOrderId", "orderNumber total items").populate("customerId", "name").lean())));
r.put("/returns/:id", asyncHandler(async (req, res) => {
  const { action, note } = req.body;
  await runTx(async (session) => {
    const ret = await Return.findOne({ _id: req.params.id, sellerId: req.seller._id, status: "requested" }).session(session);
    if (!ret) throw new ApiError(404, "Return request not found");
    const sub = await SubOrder.findById(ret.subOrderId).session(session);
    if (action === "approve") { ret.status = "approved"; await setStatus(sub, "returned", "Return approved by seller", session); }
    else if (action === "reject") { ret.status = "rejected"; await setStatus(sub, "delivered", "Return rejected: " + (note || ""), session); }
    else throw new ApiError(400, "Invalid action");
    ret.note = note; await ret.save({ session });
    await notify(ret.customerId, "Return " + ret.status, sub.orderNumber, `/orders/${sub.orderId}`, "return", { session });
  });
  ok(res, { message: "Updated" });
}));

// ----- reviews -----
r.get("/reviews", asyncHandler(async (req, res) => {
  const ids = await Product.find({ sellerId: req.seller._id }).distinct("_id");
  ok(res, await Review.find({ productId: { $in: ids } }).sort({ createdAt: -1 }).limit(50).populate("customerId", "name").populate("productId", "name").lean());
}));

// ----- payouts -----
r.get("/payouts", asyncHandler(async (req, res) => ok(res, { wallet: await walletOf(req.seller._id), payouts: await Payout.find({ sellerId: req.seller._id }).sort({ createdAt: -1 }).lean(), payoutInfo: req.seller.payoutInfo })));
r.post("/payouts", asyncHandler(async (req, res) => {
  const amount = Number(req.body.amount);
  const w = await walletOf(req.seller._id);
  if (!(amount >= 500)) throw new ApiError(400, "Minimum payout is Rs. 500");
  if (amount > w.available) throw new ApiError(400, `Only Rs. ${w.available} is available`);
  if (await Payout.exists({ sellerId: req.seller._id, status: "pending" })) throw new ApiError(400, "You already have a pending payout request");
  if (!req.seller.payoutInfo?.accountNumber) throw new ApiError(400, "Add your payout account details in Shop Settings first");
  const p = await Payout.create({ sellerId: req.seller._id, amount, note: req.body.note, payoutInfo: req.seller.payoutInfo });
  for (const a of await User.find({ role: "admin" }).select("_id").lean()) await notify(a._id, "Payout requested", `Rs. ${amount} by ${req.seller.businessName}`, "/admin/finance", "payout");
  ok(res, p, {}, 201);
}));

export default r;
