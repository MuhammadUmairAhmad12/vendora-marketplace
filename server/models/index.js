import mongoose from "mongoose";
const { Schema, model } = mongoose;
const oid = (ref, o = {}) => ({ type: Schema.Types.ObjectId, ref, ...o });
const T = { timestamps: true };

export const ORDER_STATUSES = ["pending", "confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered", "cancelled", "return_requested", "returned", "refunded"];

export const User = model("User", new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },

  //indexing: 2. Unique("email", slug, orderNumber, code)
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, match: [/^\S+@\S+\.\S+$/, "Invalid email"] },
  password: { type: String, required: true, select: false },

  //indexing: 1. Single Field("role", status, orderId, sellerId)
  role: { type: String, enum: ["customer", "seller", "admin"], default: "customer", index: true },
  phone: String, avatar: String,
  isActive: { type: Boolean, default: true },
  emailVerified: { type: Boolean, default: false },
  resetTokenHash: { type: String, select: false },
  resetTokenExpires: Date,
}, T));

export const Seller = model("Seller", new Schema({
  userId: oid("User", { required: true, unique: true }),
  businessName: { type: String, required: true, trim: true },
  cnic: String,
  documents: [{ label: String, url: String }],

  //indexing: 1. Single Field(role, "status", orderId, sellerId)
  status: { type: String, enum: ["pending", "approved", "rejected", "suspended"], default: "pending", index: true },
  commissionRate: { type: Number, min: 0, max: 100, default: null },
  rejectionReason: String,
  payoutInfo: { method: String, accountTitle: String, accountNumber: String },
}, T));


const shopSchema = new Schema({
  sellerId: oid("Seller", { required: true, unique: true }),
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true },
  description: String, logo: String, banner: String,
  contact: { phone: String, email: String },
  address: { street: String, city: String },
  isActive: { type: Boolean, default: true },
  rating: { type: Number, default: 0 }, ratingCount: { type: Number, default: 0 },
}, T);

//indexing: 4. Text("name")
shopSchema.index({ name: "text" });
export const Shop = model("Shop", shopSchema);


export const Category = model("Category", new Schema({
  name: { type: String, required: true, trim: true },

  //indexing: 2. Unique(email, "slug", orderNumber, code)
  slug: { type: String, required: true, unique: true },
  parentId: oid("Category", { default: null }),
  image: String,
  isActive: { type: Boolean, default: true },
}, T));

const productSchema = new Schema({
  sellerId: oid("Seller", { required: true }),
  shopId: oid("Shop", { required: true }),
  categoryId: oid("Category", { required: true }),
  name: { type: String, required: true, trim: true, maxlength: 160 },

  //indexing: 2. Unique(email, "slug", orderNumber, code)
  slug: { type: String, unique: true },
  description: { type: String, default: "" },
  brand: { type: String, default: "", trim: true },
  images: { type: [String], validate: [(a) => a.length <= 8, "Maximum 8 images"] },
  specs: [{ key: String, value: String, _id: false }],
  variants: [{ name: String, options: [String], _id: false }],
  price: { type: Number, required: true, min: 0 },
  discountPrice: { type: Number, min: 0, default: null },
  stock: { type: Number, default: 0, min: 0 },
  lowStockThreshold: { type: Number, default: 5, min: 0 },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  rejectionReason: String,
  isActive: { type: Boolean, default: true },
  isFeatured: { type: Boolean, default: false },
  avgRating: { type: Number, default: 0 }, reviewCount: { type: Number, default: 0 }, soldCount: { type: Number, default: 0 },
}, T);
productSchema.pre("validate", function (next) { if (this.discountPrice != null && this.discountPrice >= this.price) this.discountPrice = null; next(); });

//indexing: 4. Text("name", "description", "brand") with weights (name:10, brand:5, description:1)
productSchema.index({ name: "text", description: "text", brand: "text" }, { weights: { name: 10, brand: 5, description: 1 } });

//indexing: 3. Compound("status", "isActive", "categoryId", "price")
productSchema.index({ status: 1, isActive: 1, categoryId: 1, price: 1 });

//indexing: 3. Compound("sellerId", "createdAt")
productSchema.index({ sellerId: 1, createdAt: -1 });

//indexing: 1. Single Field("soldCount") descending
productSchema.index({ soldCount: -1 });

//indexing: 1. Single Field("createdAt") descending
productSchema.index({ createdAt: -1 });
export const Product = model("Product", productSchema);

export const Cart = model("Cart", new Schema({
  userId: oid("User", { required: true, unique: true }),
  items: [{ productId: oid("Product", { required: true }), qty: { type: Number, min: 1, required: true }, _id: false }],
  couponCode: String,
}, T));

export const Wishlist = model("Wishlist", new Schema({
  userId: oid("User", { required: true, unique: true }),
  products: [oid("Product")],
}, T));

const orderSchema = new Schema({

  //indexing: 2. Unique(email, slug, "orderNumber", code)
  orderNumber: { type: String, required: true, unique: true },
  customerId: oid("User", { required: true }),
  shippingAddress: { fullName: String, phone: String, street: String, city: String, province: String, postalCode: String },
  paymentMethod: { type: String, enum: ["cod", "sandbox"], required: true },
  paymentStatus: { type: String, enum: ["pending", "paid", "refunded", "failed"], default: "pending" },
  subtotal: Number, shippingFee: Number, discount: Number, total: Number, couponCode: String,
  status: { type: String, default: "pending" },
}, T);

//indexing: 3. Compound("customerId", "createdAt")
orderSchema.index({ customerId: 1, createdAt: -1 });
export const Order = model("Order", orderSchema);

const subOrderSchema = new Schema({

  //indexing: 1. Single Field(role, status, "orderId", sellerId)
  orderId: oid("Order", { required: true, index: true }),
  orderNumber: String,
  customerId: oid("User", { required: true }),

  //indexing: 1. Single Field(role, status, orderId, "sellerId")
  sellerId: oid("Seller", { required: true }),
  shopId: oid("Shop"),
  items: [{ productId: oid("Product"), name: String, image: String, price: Number, qty: Number, lineTotal: Number, _id: false }],
  subtotal: Number, shippingFee: Number, discount: { type: Number, default: 0 }, total: Number,
  commissionRate: Number, commissionAmount: Number, sellerEarning: Number,
  status: { type: String, enum: ORDER_STATUSES, default: "pending" },
  statusHistory: [{ status: String, at: { type: Date, default: Date.now }, note: String, _id: false }],
  shipping: { courier: String, trackingNumber: String },
}, T);

//indexing: 3. Compound("sellerId", "status", "createdAt")
subOrderSchema.index({ sellerId: 1, status: 1, createdAt: -1 });

//indexing: 3. Compound("customerId", "createdAt")
subOrderSchema.index({ customerId: 1, createdAt: -1 });

//indexing: 5. Multikey("items.productId": 1)
subOrderSchema.index({ "items.productId": 1 });

//indexing: 1. Single Field("createdAt") descending
subOrderSchema.index({ createdAt: -1 });
export const SubOrder = model("SubOrder", subOrderSchema, "suborders");

// 10. payments (no card data is ever stored)
const paymentSchema = new Schema({

  //indexing: 1. Single Field(role, status, "orderId", sellerId)
  orderId: oid("Order", { required: true, index: true }),

  //indexing: 1. Single Field("subOrderId")
  subOrderId: oid("SubOrder", { required: true, index: true }),
  customerId: oid("User", { required: true }),
  method: { type: String, enum: ["cod", "sandbox"], required: true },
  amount: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["pending", "paid", "failed", "refunded"], default: "pending" },
  transactionRef: String, paidAt: Date,
}, T);
export const Payment = model("Payment", paymentSchema);

const reviewSchema = new Schema({
  productId: oid("Product", { required: true }),
  customerId: oid("User", { required: true }),
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, maxlength: 1000, default: "" },
  images: [String],
  sellerReply: { text: String, at: Date },
  isHidden: { type: Boolean, default: false },
}, T);

//indexing: 6. Unique Compound(productId, customerId)
reviewSchema.index({ productId: 1, customerId: 1 }, { unique: true });

//indexing: 3. Compound("productId", "createdAt")
reviewSchema.index({ productId: 1, createdAt: -1 });
export const Review = model("Review", reviewSchema);

export const Coupon = model("Coupon", new Schema({

  //indexing: 2. Unique(email, slug, orderNumber, "code")
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  type: { type: String, enum: ["percent", "fixed"], required: true },
  value: { type: Number, required: true, min: 0 },
  minPurchase: { type: Number, default: 0 },
  maxDiscount: { type: Number, default: null },
  expiresAt: Date,
  usageLimit: { type: Number, default: null },
  usedCount: { type: Number, default: 0 },
  usedBy: [oid("User")],
  isActive: { type: Boolean, default: true },
}, T));

export const Commission = model("Commission", new Schema({

  //indexing: 2. Unique("subOrderId")
  subOrderId: oid("SubOrder", { required: true, unique: true }),

  //indexing: 1. Single Field(role, status, orderId, "sellerId")
  sellerId: oid("Seller", { required: true, index: true }),
  gross: Number, rate: Number, commissionAmount: Number, sellerEarning: Number,
  status: { type: String, enum: ["pending", "earned", "reversed"], default: "pending" },
}, T));

// 14. payouts
export const Payout = model("Payout", new Schema({

  //indexing: 1. Single Field(role, status, orderId, "sellerId")
  sellerId: oid("Seller", { required: true, index: true }),
  amount: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ["pending", "approved", "rejected", "paid"], default: "pending" },
  note: String, adminNote: String, processedAt: Date,
  payoutInfo: { method: String, accountTitle: String, accountNumber: String },
}, T));


export const Address = model("Address", new Schema({

  //indexing: 1. Single Field("userId")
  userId: oid("User", { required: true, index: true }),
  label: { type: String, default: "Home" },
  fullName: { type: String, required: true }, phone: { type: String, required: true },
  street: { type: String, required: true }, city: { type: String, required: true },
  province: String, postalCode: String,
  isDefault: { type: Boolean, default: false },
}, T));


const notifSchema = new Schema({
  userId: oid("User", { required: true }),
  title: String, message: String, link: String, type: { type: String, default: "info" },
  isRead: { type: Boolean, default: false },
}, T);

//indexing: 3. Compound("userId", "createdAt")
notifSchema.index({ userId: 1, createdAt: -1 });
export const Notification = model("Notification", notifSchema);


export const SupportTicket = model("SupportTicket", new Schema({

  //indexing: 1. Single Field("userId")
  userId: oid("User", { required: true, index: true }),
  role: String,
  subject: { type: String, required: true, trim: true },
  status: { type: String, enum: ["open", "in_progress", "resolved", "closed"], default: "open" },
  messages: [{ senderId: oid("User"), senderRole: String, text: String, at: { type: Date, default: Date.now }, _id: false }],
}, T), "supportTickets");

const logSchema = new Schema({
  userId: oid("User"), action: String, entity: String, entityId: Schema.Types.ObjectId,
  meta: Schema.Types.Mixed, ip: String,
}, T);

//indexing: 1. Single Field("createdAt") descending
logSchema.index({ createdAt: -1 });
export const ActivityLog = model("ActivityLog", logSchema, "activityLogs");


export const Return = model("Return", new Schema({

  //indexing: 1. Single Field("subOrderId")
  subOrderId: oid("SubOrder", { required: true, index: true }),
  orderId: oid("Order"), customerId: oid("User", { required: true }), sellerId: oid("Seller", { required: true }),
  reason: { type: String, required: true },
  status: { type: String, enum: ["requested", "approved", "rejected", "refunded"], default: "requested" },
  refundAmount: { type: Number, default: 0 }, note: String,
}, T));

const invSchema = new Schema({
  productId: oid("Product", { required: true }), sellerId: oid("Seller", { required: true }),
  type: { type: String, enum: ["in", "out", "order", "return", "adjust"], required: true },
  qty: { type: Number, required: true },
  balanceAfter: Number, reason: String, refId: Schema.Types.ObjectId,
}, T);

//indexing: 3. Compound("productId", "createdAt")
invSchema.index({ productId: 1, createdAt: -1 });

//indexing: 3. Compound("sellerId", "createdAt")
invSchema.index({ sellerId: 1, createdAt: -1 });
export const InventoryMovement = model("InventoryMovement", invSchema, "inventoryMovements");


export const Setting = model("Setting", new Schema({

  //indexing: 2. Unique("key")
  key: { type: String, unique: true, default: "global" },
  siteName: { type: String, default: "VENDORA" }, tagline: { type: String, default: "Shop Smart. Sell More." },
  commissionRate: { type: Number, default: 5, min: 0, max: 100 },
  shippingFee: { type: Number, default: 250 }, freeShippingThreshold: { type: Number, default: 5000 },
  requireProductApproval: { type: Boolean, default: true }, returnWindowDays: { type: Number, default: 7 },
  contact: { email: { type: String, default: "support@vendora.pk" }, phone: { type: String, default: "+92 300 0000000" }, address: { type: String, default: "Lahore, Pakistan" } },
  social: { facebook: String, instagram: String, twitter: String },
  banners: [{ title: String, subtitle: String, image: String, link: String, _id: false }],
  returnPolicy: { type: String, default: "Items can be returned within 7 days of delivery if unused and in original packaging." },
  privacyPolicy: { type: String, default: "We only collect the data needed to process your orders. We never store card details." },
  terms: { type: String, default: "By using VENDORA you agree to our marketplace rules for buyers and sellers." },
}, T));
export const getSettings = async () => (await Setting.findOne({ key: "global" })) || (await Setting.create({ key: "global" }));

//indexing: 2. Unique("email") in Newsletter
export const Newsletter = model("Newsletter", new Schema({ email: { type: String, required: true, unique: true, lowercase: true, trim: true } }, T));