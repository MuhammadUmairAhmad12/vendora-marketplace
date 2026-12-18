import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import * as M from "../models/index.js";
import { slug, slugify, round2 } from "../utils/helpers.js";
import { recomputeRating } from "../services/marketplace.js";

await mongoose.connect(process.env.MONGO_URI);
console.log("Connected. Clearing old data...");
for (const m of [M.User, M.Seller, M.Shop, M.Category, M.Product, M.Cart, M.Wishlist, M.Order, M.SubOrder, M.Payment, M.Review, M.Coupon, M.Commission, M.Payout, M.Address, M.Notification, M.SupportTicket, M.ActivityLog, M.Return, M.InventoryMovement, M.Setting, M.Newsletter]) await m.deleteMany({});
for (const m of [M.User, M.Seller, M.Shop, M.Category, M.Product, M.Order, M.SubOrder, M.Payment, M.Review, M.Coupon, M.Commission]) await m.syncIndexes();

const pw = await bcrypt.hash("Password@123", 10);
await M.User.create({ name: "VENDORA Admin", email: "admin@vendora.com", password: await bcrypt.hash("Admin@123", 10), role: "admin", emailVerified: true });
const customers = await M.User.insertMany(["Ali Khan", "Sara Ahmed", "Usman Tariq"].map((n, i) => ({ name: n, email: `customer${i + 1}@vendora.com`, password: pw, role: "customer", phone: `030000000${i}`, emailVerified: true })));

const sellers = [], shops = [];
for (const [i, [biz, rate]] of [["TechZone Lahore", null], ["StyleHub", 8], ["HomeNest", 10]].entries()) {
  const u = await M.User.create({ name: `${biz} Owner`, email: `seller${i + 1}@vendora.com`, password: pw, role: "seller", emailVerified: true });
  const s = await M.Seller.create({ userId: u._id, businessName: biz, status: "approved", commissionRate: rate, cnic: "35202-0000000-0", payoutInfo: { method: "Bank", accountTitle: biz, accountNumber: "PK00VNDR0000000000000" + i } });
  shops.push(await M.Shop.create({ sellerId: s._id, name: biz, slug: slugify(biz), description: `Official ${biz} store on VENDORA`, address: { city: "Lahore" }, contact: { email: u.email } }));
  sellers.push(s);
}

const cats = [];
for (const n of ["Electronics", "Fashion and Clothing", "Shoes and Accessories", "Home and Furniture", "Beauty and Personal Care", "Sports and Fitness", "Books and Stationery", "Grocery and Daily Essentials"]) cats.push(await M.Category.create({ name: n, slug: slug(n) }));
await M.Category.create({ name: "Mobile Phones", slug: "mobile-phones", parentId: cats[0]._id });
await M.Category.create({ name: "Mens Wear", slug: "mens-wear", parentId: cats[1]._id });
await M.Category.create({ name: "Womens Wear", slug: "womens-wear", parentId: cats[1]._id });

const P = [
  ["Wireless Earbuds Pro", "SoundMax", 0, 4500, 3999, 50, 0], ["Smart Watch Series 5", "FitTech", 0, 8500, null, 30, 0], ["Android Smartphone 128GB", "Nova", 0, 54999, 49999, 20, 0], ["Bluetooth Speaker", "SoundMax", 0, 3200, null, 60, 0],
  ["Cotton Kurta Men", "Khaadi Style", 1, 2800, 2499, 100, 1], ["Lawn Suit 3-Piece", "Elegance", 1, 5200, 4500, 70, 1], ["Denim Jacket", "UrbanFit", 1, 4200, null, 40, 1],
  ["Leather Sandals", "Walkease", 2, 3100, 2800, 55, 1], ["Running Shoes", "SprintX", 2, 6800, 5999, 35, 1],
  ["LED Table Lamp", "HomeGlow", 3, 3200, null, 45, 2], ["Wooden Study Table", "WoodCraft", 3, 18500, 16999, 10, 2], ["Memory Foam Pillow", "DreamWell", 3, 1900, null, 80, 2],
  ["Face Wash Gel", "PureSkin", 4, 650, 590, 200, 2], ["Yoga Mat", "FlexPro", 5, 2200, 1999, 60, 2], ["Notebook Pack of 5", "PaperPlus", 6, 850, null, 150, 1], ["Premium Basmati Rice 5kg", "Golden Grain", 7, 1750, 1650, 120, 2],
];
const products = [];
for (const [i, [name, brand, c, price, disc, stock, si]] of P.entries()) {
  const sl = slugify(name);
  products.push(await M.Product.create({
    sellerId: sellers[si]._id, shopId: shops[si]._id, categoryId: cats[c]._id, name, slug: sl, brand, price, discountPrice: disc, stock,
    description: `${name} by ${brand}. High quality product available on VENDORA with fast delivery across Pakistan.`,
    images: [`https://picsum.photos/seed/${sl}/600/600`, `https://picsum.photos/seed/${sl}b/600/600`],
    specs: [{ key: "Brand", value: brand }, { key: "Warranty", value: "1 Year" }], variants: i < 7 ? [{ name: "Color", options: ["Black", "White"] }] : [],
    status: "approved", isFeatured: i % 4 === 0,
  }));
  await M.InventoryMovement.create({ productId: products[i]._id, sellerId: sellers[si]._id, type: "in", qty: stock, balanceAfter: stock, reason: "Initial stock" });
}

await M.Setting.create({ key: "global", banners: [{ title: "Mega Marketplace Sale", subtitle: "Up to 30% off from trusted sellers", image: "https://picsum.photos/seed/vendora-banner/1400/500", link: "/products" }] });
await M.Coupon.create([
  { code: "WELCOME10", type: "percent", value: 10, minPurchase: 2000, maxDiscount: 1000, expiresAt: new Date(Date.now() + 90 * 864e5), usageLimit: 500 },
  { code: "FLAT500", type: "fixed", value: 500, minPurchase: 5000, expiresAt: new Date(Date.now() + 90 * 864e5), usageLimit: 100 },
]);

// historical orders so dashboards and aggregation charts have data
const settings = await M.getSettings();
const rand = (n) => Math.floor(Math.random() * n);
const buyers = [];
for (let i = 0; i < 45; i++) {
  const cust = customers[rand(3)], prod = products[rand(products.length)], qty = 1 + rand(3);
  const date = new Date(Date.now() - rand(150) * 864e5 - rand(8e7));
  const status = i % 11 === 0 ? "cancelled" : i >= 42 ? ["pending", "processing", "shipped"][i - 42] : "delivered";
  const price = prod.discountPrice || prod.price, subtotal = price * qty;
  const shippingFee = subtotal >= settings.freeShippingThreshold ? 0 : settings.shippingFee;
  const seller = sellers.find((s) => String(s._id) === String(prod.sellerId));
  const rate = seller.commissionRate ?? settings.commissionRate, commissionAmount = round2((subtotal * rate) / 100);
  const orderNumber = "VND-SEED-" + (1000 + i), total = subtotal + shippingFee;
  const method = i % 3 === 0 ? "sandbox" : "cod";
  const order = await M.Order.create({ orderNumber, customerId: cust._id, paymentMethod: method, paymentStatus: status === "delivered" ? "paid" : status === "cancelled" ? "failed" : "pending", subtotal, shippingFee, discount: 0, total, status, createdAt: date, shippingAddress: { fullName: cust.name, phone: cust.phone, street: "House 12, Street 4", city: "Lahore" } });
  const sub = await M.SubOrder.create({ orderId: order._id, orderNumber, customerId: cust._id, sellerId: prod.sellerId, shopId: prod.shopId, items: [{ productId: prod._id, name: prod.name, image: prod.images[0], price, qty, lineTotal: subtotal }], subtotal, shippingFee, discount: 0, total, commissionRate: rate, commissionAmount, sellerEarning: round2(subtotal - commissionAmount), status, createdAt: date, statusHistory: [{ status: "pending", at: date }, ...(status === "delivered" ? [{ status: "delivered", at: date }] : [])] });
  await M.Payment.create({ orderId: order._id, subOrderId: sub._id, customerId: cust._id, method, amount: total, status: status === "delivered" ? "paid" : status === "cancelled" ? "failed" : "pending", paidAt: status === "delivered" ? date : undefined, createdAt: date });
  await M.Commission.create({ subOrderId: sub._id, sellerId: prod.sellerId, gross: subtotal, rate, commissionAmount, sellerEarning: sub.sellerEarning, status: status === "delivered" ? "earned" : status === "cancelled" ? "reversed" : "pending", createdAt: date });
  if (status === "delivered") { await M.Product.updateOne({ _id: prod._id }, { $inc: { soldCount: qty } }); buyers.push([cust._id, prod._id]); }
}
const comments = ["Excellent quality, highly recommended.", "Good value for money.", "Fast delivery and well packed.", "Works as described."];
const seen = new Set(); let n = 0;
for (const [c, p] of buyers) { const k = `${c}-${p}`; if (seen.has(k) || n >= 14) continue; seen.add(k); n++; await M.Review.create({ productId: p, customerId: c, rating: 3 + rand(3), comment: comments[rand(4)] }); }
for (const p of products) await recomputeRating(p._id);

console.log("\nSeed complete.");
console.log("Admin   : admin@vendora.com / Admin@123");
console.log("Sellers : seller1@vendora.com, seller2@..., seller3@...  / Password@123");
console.log("Customer: customer1@vendora.com, customer2@..., customer3@... / Password@123");
console.log("Coupons : WELCOME10, FLAT500");
await mongoose.disconnect();
