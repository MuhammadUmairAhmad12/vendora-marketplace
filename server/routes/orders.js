import { Router } from "express";
import { Cart, Product, Coupon, Order, SubOrder, Payment, Commission, Seller, Address, Return, InventoryMovement, getSettings } from "../models/index.js";
import { protect, authorize } from "../middleware/auth.js";
import { ApiError, asyncHandler, ok, paginate, pageMeta, notify, logActivity, round2 } from "../utils/helpers.js";
import { runTx, priceCart, validateCoupon, cancelSubOrder, setStatus, syncOrder } from "../services/marketplace.js";

export const ordersRouter = Router();
ordersRouter.use(protect, authorize("customer"));

// CHECKOUT: one transaction = stock deduction + order + suborders + payments + commissions + inventory log
ordersRouter.post("/", asyncHandler(async (req, res) => {
  const { addressId, shippingAddress, paymentMethod = "cod" } = req.body;
  if (!["cod", "sandbox"].includes(paymentMethod)) throw new ApiError(400, "Invalid payment method");
  let addr = shippingAddress;
  if (addressId) { addr = await Address.findOne({ _id: addressId, userId: req.user._id }).lean(); if (!addr) throw new ApiError(404, "Address not found"); }
  if (!addr || !addr.fullName || !addr.phone || !addr.street || !addr.city) throw new ApiError(400, "Complete shipping address is required");
  const settings = await getSettings();
  const cid = req.user._id;

  const result = await runTx(async (session) => {
    const cart = await Cart.findOne({ userId: cid }).session(session);
    if (!cart || !cart.items.length) throw new ApiError(400, "Your cart is empty");
    const products = await Product.find({ _id: { $in: cart.items.map((i) => i.productId) } }).session(session).lean();
    const map = new Map(products.map((p) => [String(p._id), p]));
    const lines = cart.items.map((it) => {
      const p = map.get(String(it.productId));
      if (!p || p.status !== "approved" || !p.isActive) throw new ApiError(400, `"${p?.name || "A product"}" is no longer available`);
      return { product: p, qty: it.qty };
    });
    let coupon = null;
    if (cart.couponCode) coupon = await validateCoupon(cart.couponCode, cid, priceCart(lines, settings, null).subtotal, session);
    const priced = priceCart(lines, settings, coupon);

    const balances = new Map();
    for (const l of lines) {
      const p = await Product.findOneAndUpdate({ _id: l.product._id, stock: { $gte: l.qty } }, { $inc: { stock: -l.qty, soldCount: l.qty } }, { new: true, session });
      if (!p) throw new ApiError(409, `Insufficient stock for "${l.product.name}"`);
      balances.set(String(p._id), p.stock);
    }
    if (coupon) {
      const c = await Coupon.updateOne({ _id: coupon._id, $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] }, { $inc: { usedCount: 1 }, $addToSet: { usedBy: cid } }, { session });
      if (c.modifiedCount !== 1) throw new ApiError(400, "Coupon usage limit reached");
    }
    const orderNumber = "VND-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
    const [order] = await Order.create([{
      orderNumber, customerId: cid, paymentMethod, subtotal: priced.subtotal, shippingFee: priced.shippingFee, discount: priced.discount, total: priced.total, couponCode: coupon?.code,
      shippingAddress: { fullName: addr.fullName, phone: addr.phone, street: addr.street, city: addr.city, province: addr.province, postalCode: addr.postalCode },
    }], { session });

    const sellers = await Seller.find({ _id: { $in: priced.groups.map((g) => g.sellerId) } }).session(session).lean();
    const subs = [];
    for (const g of priced.groups) {
      const seller = sellers.find((s) => String(s._id) === String(g.sellerId));
      const rate = seller?.commissionRate ?? settings.commissionRate;   // rate frozen on this record
      const base = g.subtotal - g.discount;
      const commissionAmount = round2((base * rate) / 100);
      const sellerEarning = round2(base - commissionAmount);
      const [sub] = await SubOrder.create([{
        orderId: order._id, orderNumber, customerId: cid, sellerId: g.sellerId, shopId: g.shopId, items: g.items,
        subtotal: g.subtotal, shippingFee: g.shippingFee, discount: g.discount, total: g.total,
        commissionRate: rate, commissionAmount, sellerEarning, statusHistory: [{ status: "pending", note: "Order placed" }],
      }], { session });
      await Payment.create([{ orderId: order._id, subOrderId: sub._id, customerId: cid, method: paymentMethod, amount: g.total }], { session });
      await Commission.create([{ subOrderId: sub._id, sellerId: g.sellerId, gross: base, rate, commissionAmount, sellerEarning }], { session });
      for (const it of g.items) {
        await InventoryMovement.create([{ productId: it.productId, sellerId: g.sellerId, type: "order", qty: -it.qty, balanceAfter: balances.get(String(it.productId)), reason: `Order ${orderNumber}`, refId: sub._id }], { session });
      }
      await notify(seller.userId, "New order received", `${orderNumber} - Rs. ${g.total}`, "/seller/orders", "order", { session });
      subs.push(sub);
    }
    await Cart.deleteOne({ _id: cart._id }, { session });
    await notify(cid, "Order placed", `Your order ${orderNumber} was placed successfully`, `/orders/${order._id}`, "order", { session });
    return { order, subs };
  });
  logActivity(req, "order.create", "Order", result.order._id, { total: result.order.total });
  ok(res, { order: result.order, subOrders: result.subs }, {}, 201);
}));

ordersRouter.get("/", asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req, 8);
  const f = { customerId: req.user._id };
  const [orders, total] = await Promise.all([Order.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), Order.countDocuments(f)]);
  const subs = await SubOrder.find({ orderId: { $in: orders.map((o) => o._id) } }).populate("shopId", "name slug").lean();
  ok(res, orders.map((o) => ({ ...o, subOrders: subs.filter((s) => String(s.orderId) === String(o._id)) })), pageMeta(page, limit, total));
}));

ordersRouter.get("/:id", asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, customerId: req.user._id }).lean();
  if (!order) throw new ApiError(404, "Order not found");
  const [subOrders, payments, returns] = await Promise.all([
    SubOrder.find({ orderId: order._id }).populate("shopId", "name slug").lean(),
    Payment.find({ orderId: order._id }).lean(),
    Return.find({ orderId: order._id }).lean(),
  ]);
  ok(res, { order, subOrders, payments, returns });
}));

ordersRouter.put("/:id/cancel", asyncHandler(async (req, res) => {
  const n = await runTx(async (session) => {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.user._id }).session(session);
    if (!order) throw new ApiError(404, "Order not found");
    const subs = await SubOrder.find({ orderId: order._id, status: { $in: ["pending", "confirmed"] } }).session(session);
    if (!subs.length) throw new ApiError(400, "This order can no longer be cancelled");
    for (const s of subs) { await cancelSubOrder(s, "Cancelled by customer", session); await notify((await Seller.findById(s.sellerId).session(session)).userId, "Order cancelled", s.orderNumber, "/seller/orders", "order", { session }); }
    return subs.length;
  });
  ok(res, { message: `${n} seller order(s) cancelled` });
}));

ordersRouter.post("/suborders/:id/return", asyncHandler(async (req, res) => {
  const { reason } = req.body;
  if (!reason) throw new ApiError(400, "Please give a reason");
  const settings = await getSettings();
  await runTx(async (session) => {
    const sub = await SubOrder.findOne({ _id: req.params.id, customerId: req.user._id }).session(session);
    if (!sub) throw new ApiError(404, "Order not found");
    if (sub.status !== "delivered") throw new ApiError(400, "Only delivered orders can be returned");
    const d = [...sub.statusHistory].reverse().find((h) => h.status === "delivered")?.at || sub.updatedAt;
    if (Date.now() - new Date(d).getTime() > settings.returnWindowDays * 864e5) throw new ApiError(400, `Return window (${settings.returnWindowDays} days) has passed`);
    await Return.create([{ subOrderId: sub._id, orderId: sub.orderId, customerId: sub.customerId, sellerId: sub.sellerId, reason }], { session });
    await setStatus(sub, "return_requested", reason, session);
    await notify((await Seller.findById(sub.sellerId).session(session)).userId, "Return requested", sub.orderNumber, "/seller/returns", "return", { session });
  });
  ok(res, { message: "Return requested" });
}));

export const paymentsRouter = Router();
paymentsRouter.use(protect, authorize("customer"));
// SANDBOX ONLY: simulates a gateway callback. No real money, no card data.
paymentsRouter.post("/sandbox/:orderId", asyncHandler(async (req, res) => {
  await runTx(async (session) => {
    const order = await Order.findOne({ _id: req.params.orderId, customerId: req.user._id }).session(session);
    if (!order) throw new ApiError(404, "Order not found");
    if (order.paymentMethod !== "sandbox") throw new ApiError(400, "This order uses Cash on Delivery");
    const r = await Payment.updateMany({ orderId: order._id, status: "pending" }, { status: "paid", paidAt: new Date(), transactionRef: "SANDBOX-" + Math.random().toString(36).slice(2, 10).toUpperCase() }, { session });
    if (!r.modifiedCount) throw new ApiError(400, "Nothing to pay");
    await syncOrder(order._id, session);
  });
  ok(res, { message: "Sandbox payment recorded (test mode, no real money)" });
}));
