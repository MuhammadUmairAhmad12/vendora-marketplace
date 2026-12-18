import { Router } from "express";
import { SubOrder, User, Return } from "../models/index.js";
import { protect, authorize, sellerOnly } from "../middleware/auth.js";
import { asyncHandler, ok } from "../utils/helpers.js";

const r = Router();
const FMT = {
  daily: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
  weekly: { $dateToString: { format: "%Y-%m-%d", date: { $dateTrunc: { date: "$createdAt", unit: "week", startOfWeek: "monday" } } } },
  monthly: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
  yearly: { $dateToString: { format: "%Y", date: "$createdAt" } },
};
const DAYS = { daily: 30, weekly: 84, monthly: 365, yearly: 3650 };
const LIVE = { $nin: ["cancelled", "refunded"] };

const salesSeries = (period = "monthly", match = {}) =>
  SubOrder.aggregate([
    { $match: { ...match, status: LIVE, createdAt: { $gte: new Date(Date.now() - (DAYS[period] || 365) * 864e5) } } },
    { $group: { _id: FMT[period] || FMT.monthly, sales: { $sum: "$total" }, orders: { $sum: 1 }, commission: { $sum: "$commissionAmount" }, earnings: { $sum: "$sellerEarning" } } },
    { $sort: { _id: 1 } },
  ]);

r.get("/admin", protect, authorize("admin"), asyncHandler(async (req, res) => {
  const live = { status: LIVE };
  const [sales, sellerWise, topProducts, categorySales, orderStatus, customerGrowth, refundStats] = await Promise.all([
    salesSeries(req.query.period),
    SubOrder.aggregate([{ $match: live }, { $group: { _id: "$sellerId", sales: { $sum: "$total" }, orders: { $sum: 1 }, commission: { $sum: "$commissionAmount" } } }, { $sort: { sales: -1 } }, { $limit: 8 },
      { $lookup: { from: "sellers", localField: "_id", foreignField: "_id", as: "s" } }, { $unwind: "$s" }, { $project: { name: "$s.businessName", sales: 1, orders: 1, commission: 1 } }]),
    SubOrder.aggregate([{ $match: live }, { $unwind: "$items" }, { $group: { _id: "$items.productId", name: { $first: "$items.name" }, units: { $sum: "$items.qty" }, revenue: { $sum: "$items.lineTotal" } } }, { $sort: { revenue: -1 } }, { $limit: 8 }]),
    SubOrder.aggregate([{ $match: live }, { $unwind: "$items" },
      { $lookup: { from: "products", localField: "items.productId", foreignField: "_id", as: "p" } }, { $unwind: "$p" },
      { $group: { _id: "$p.categoryId", sales: { $sum: "$items.lineTotal" }, units: { $sum: "$items.qty" } } },
      { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "c" } }, { $unwind: "$c" },
      { $project: { name: "$c.name", sales: 1, units: 1 } }, { $sort: { sales: -1 } }]),
    SubOrder.aggregate([{ $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$total" } } }, { $sort: { count: -1 } }]),
    User.aggregate([{ $match: { role: "customer" } }, { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, customers: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Return.aggregate([{ $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$refundAmount" } } }]),
  ]);
  ok(res, { sales, sellerWise, topProducts, categorySales, orderStatus, customerGrowth, refundStats });
}));

r.get("/seller", ...sellerOnly, asyncHandler(async (req, res) => ok(res, { sales: await salesSeries(req.query.period, { sellerId: req.seller._id }) })));

// customer purchase history (aggregation): spend per month + favourite categories
r.get("/my-purchases", protect, authorize("customer"), asyncHandler(async (req, res) => {
  const match = { customerId: req.user._id, status: LIVE };
  const [monthly, categories] = await Promise.all([
    SubOrder.aggregate([{ $match: match }, { $group: { _id: FMT.monthly, spent: { $sum: "$total" }, orders: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    SubOrder.aggregate([{ $match: match }, { $unwind: "$items" }, { $lookup: { from: "products", localField: "items.productId", foreignField: "_id", as: "p" } }, { $unwind: "$p" },
      { $group: { _id: "$p.categoryId", spent: { $sum: "$items.lineTotal" } } }, { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "c" } }, { $unwind: "$c" }, { $project: { name: "$c.name", spent: 1 } }, { $sort: { spent: -1 } }]),
  ]);
  ok(res, { monthly, categories });
}));
export default r;
