import { Router } from "express";
import mongoose from "mongoose";
import { Product, Category, Shop, Review, Newsletter, getSettings } from "../models/index.js";
import { ApiError, asyncHandler, ok, paginate, pageMeta } from "../utils/helpers.js";

const PUB = { status: "approved", isActive: true };

export const categoriesRouter = Router();
categoriesRouter.get("/", asyncHandler(async (req, res) => ok(res, await Category.find({ isActive: true }).sort({ name: 1 }).lean())));

export const settingsRouter = Router();
settingsRouter.get("/public", asyncHandler(async (req, res) => {
  const s = (await getSettings()).toObject();
  const { siteName, tagline, contact, social, banners, returnPolicy, privacyPolicy, terms, shippingFee, freeShippingThreshold, returnWindowDays } = s;
  ok(res, { siteName, tagline, contact, social, banners, returnPolicy, privacyPolicy, terms, shippingFee, freeShippingThreshold, returnWindowDays });
}));
settingsRouter.post("/newsletter", asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new ApiError(400, "Enter a valid email");
  await Newsletter.updateOne({ email }, { email }, { upsert: true });
  ok(res, { message: "Subscribed" });
}));

export const productsRouter = Router();
const SORTS = { newest: { createdAt: -1 }, popular: { soldCount: -1 }, price_asc: { price: 1 }, price_desc: { price: -1 }, rating: { avgRating: -1, reviewCount: -1 } };

productsRouter.get("/", asyncHandler(async (req, res) => {
  const { q, category, brand, minPrice, maxPrice, rating, inStock, shop, sort = "newest", featured } = req.query;
  const { page, limit, skip } = paginate(req, 12);
  const f = { ...PUB };
  if (category) {
    const cat = mongoose.isValidObjectId(category) ? await Category.findById(category) : await Category.findOne({ slug: category });
    if (cat) { const kids = await Category.find({ parentId: cat._id }).distinct("_id"); f.categoryId = { $in: [cat._id, ...kids] }; }
    else f.categoryId = null;
  }
  if (q) f.$text = { $search: q };
  if (brand) f.brand = { $in: String(brand).split(",") };
  if (minPrice || maxPrice) f.price = { ...(minPrice && { $gte: +minPrice }), ...(maxPrice && { $lte: +maxPrice }) };
  if (rating) f.avgRating = { $gte: +rating };
  if (inStock === "true") f.stock = { $gt: 0 };
  if (shop && mongoose.isValidObjectId(shop)) f.shopId = shop;
  if (featured === "true") f.isFeatured = true;
  const [items, total] = await Promise.all([
    Product.find(f).populate("shopId", "name slug").populate("categoryId", "name slug").sort(SORTS[sort] || SORTS.newest).skip(skip).limit(limit).lean(),
    Product.countDocuments(f),
  ]);
  ok(res, items, pageMeta(page, limit, total));
}));

productsRouter.get("/brands", asyncHandler(async (req, res) => ok(res, (await Product.distinct("brand", PUB)).filter(Boolean).sort())));

productsRouter.get("/home", asyncHandler(async (req, res) => {
  const q = (sort, extra = {}, n = 8) => Product.find({ ...PUB, stock: { $gt: 0 }, ...extra }).sort(sort).limit(n).populate("shopId", "name slug").lean();
  const [trending, newArrivals, bestSelling, featured, deals, shops, testimonials] = await Promise.all([
    q({ reviewCount: -1, soldCount: -1 }), q({ createdAt: -1 }), q({ soldCount: -1 }),
    q({ soldCount: -1 }, { isFeatured: true }), q({ createdAt: -1 }, { discountPrice: { $ne: null } }),
    Shop.find({ isActive: true }).sort({ rating: -1, ratingCount: -1 }).limit(6).lean(),
    Review.find({ rating: { $gte: 4 }, isHidden: false, comment: { $ne: "" } }).sort({ createdAt: -1 }).limit(3).populate("customerId", "name").populate("productId", "name").lean(),
  ]);
  ok(res, { trending, newArrivals, bestSelling, featured, deals, shops, testimonials });
}));

productsRouter.get("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const f = mongoose.isValidObjectId(id) ? { _id: id } : { slug: id };
  const p = await Product.findOne({ ...f, ...PUB }).populate("shopId", "name slug logo rating ratingCount description").populate("categoryId", "name slug").lean();
  if (!p) throw new ApiError(404, "Product not found");
  const [related, similar] = await Promise.all([
    Product.find({ ...PUB, _id: { $ne: p._id }, categoryId: p.categoryId._id }).sort({ soldCount: -1 }).limit(4).populate("shopId", "name slug").lean(),
    p.brand ? Product.find({ ...PUB, _id: { $ne: p._id }, brand: p.brand }).limit(4).populate("shopId", "name slug").lean() : [],
  ]);
  ok(res, { product: p, related, similar });
}));

export const shopsRouter = Router();
shopsRouter.get("/", asyncHandler(async (req, res) => ok(res, await Shop.find({ isActive: true }).sort({ rating: -1 }).lean())));
shopsRouter.get("/:slug", asyncHandler(async (req, res) => {
  const s = await Shop.findOne({ slug: req.params.slug, isActive: true }).lean();
  if (!s) throw new ApiError(404, "Shop not found");
  ok(res, { ...s, productCount: await Product.countDocuments({ shopId: s._id, ...PUB }) });
}));
