import { Router } from "express";
import { Review, Product, SubOrder, Seller } from "../models/index.js";
import { protect, authorize } from "../middleware/auth.js";
import { ApiError, asyncHandler, ok, paginate, pageMeta, notify, pick } from "../utils/helpers.js";
import { recomputeRating } from "../services/marketplace.js";

const r = Router();
r.get("/", asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req, 6);
  const f = { productId: req.query.productId, isHidden: false };
  const [items, total] = await Promise.all([
    Review.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("customerId", "name avatar").lean(),
    Review.countDocuments(f),
  ]);
  ok(res, items, pageMeta(page, limit, total));
}));

r.post("/", protect, authorize("customer"), asyncHandler(async (req, res) => {
  const { productId, rating, comment = "", images = [] } = req.body;
  const bought = await SubOrder.exists({ customerId: req.user._id, status: "delivered", "items.productId": productId });
  if (!bought) throw new ApiError(403, "Only customers who received this product can review it (verified purchase)");
  if (await Review.exists({ productId, customerId: req.user._id })) throw new ApiError(409, "You already reviewed this product. Edit your review instead.");
  const rv = await Review.create({ productId, customerId: req.user._id, rating, comment, images });
  await recomputeRating(productId);
  const p = await Product.findById(productId).select("sellerId name");
  const s = await Seller.findById(p.sellerId);
  await notify(s.userId, "New review", `${p.name}: ${rating} stars`, "/seller/reviews", "review");
  ok(res, rv, {}, 201);
}));

r.put("/:id", protect, authorize("customer"), asyncHandler(async (req, res) => {
  const rv = await Review.findOne({ _id: req.params.id, customerId: req.user._id });
  if (!rv) throw new ApiError(404, "Review not found");
  Object.assign(rv, pick(req.body, ["rating", "comment", "images"]));
  await rv.save();
  await recomputeRating(rv.productId);
  ok(res, rv);
}));

r.delete("/:id", protect, authorize("customer", "admin"), asyncHandler(async (req, res) => {
  const f = req.user.role === "admin" ? { _id: req.params.id } : { _id: req.params.id, customerId: req.user._id };
  const rv = await Review.findOneAndDelete(f);
  if (!rv) throw new ApiError(404, "Review not found");
  await recomputeRating(rv.productId);
  ok(res, { message: "Deleted" });
}));

r.put("/:id/reply", protect, authorize("seller"), asyncHandler(async (req, res) => {
  const seller = await Seller.findOne({ userId: req.user._id });
  const rv = await Review.findById(req.params.id);
  if (!rv) throw new ApiError(404, "Review not found");
  if (!(await Product.exists({ _id: rv.productId, sellerId: seller._id }))) throw new ApiError(403, "Not your product");
  rv.sellerReply = { text: req.body.text, at: new Date() };
  await rv.save();
  ok(res, rv);
}));
export default r;
