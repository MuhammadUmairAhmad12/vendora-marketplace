import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { User, Seller, Shop } from "../models/index.js";
import { ApiError, asyncHandler, ok, logActivity, slugify, pick } from "../utils/helpers.js";
import { protect, signToken } from "../middleware/auth.js";

const r = Router();
const pub = (u) => ({ _id: u._id, name: u.name, email: u.email, role: u.role, phone: u.phone, avatar: u.avatar, emailVerified: u.emailVerified });
const sessionOf = async (u) => ({ token: signToken(u._id), user: pub(u), seller: u.role === "seller" ? await Seller.findOne({ userId: u._id }).lean() : null });

r.post("/register", asyncHandler(async (req, res) => {
  const { name, email, password, phone, role = "customer", businessName } = req.body;
  if (!name || !email || !password) throw new ApiError(400, "Name, email and password are required");
  if (password.length < 6) throw new ApiError(400, "Password must be at least 6 characters");
  if (!["customer", "seller"].includes(role)) throw new ApiError(400, "Invalid role");
  if (role === "seller" && !businessName) throw new ApiError(400, "Business name is required for sellers");
  if (await User.findOne({ email: email.toLowerCase() })) throw new ApiError(409, "Email already registered");
  const user = await User.create({ name, email, phone, role, password: await bcrypt.hash(password, 10) });
  if (role === "seller") {
    const seller = await Seller.create({ userId: user._id, businessName });
    await Shop.create({ sellerId: seller._id, name: businessName, slug: slugify(businessName), contact: { email, phone } });
  }
  logActivity({ user, ip: req.ip }, "user.register", "User", user._id, { role });
  ok(res, await sessionOf(user), {}, 201);
}));

r.post("/login", asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email || "").toLowerCase() }).select("+password");
  if (!user || !(await bcrypt.compare(password || "", user.password))) throw new ApiError(401, "Invalid email or password");
  if (!user.isActive) throw new ApiError(403, "Your account is suspended");
  logActivity({ user, ip: req.ip }, "user.login", "User", user._id);
  ok(res, await sessionOf(user));
}));

r.get("/me", protect, asyncHandler(async (req, res) => {
  const s = await sessionOf(req.user);
  ok(res, { user: s.user, seller: s.seller });
}));

r.put("/profile", protect, asyncHandler(async (req, res) => {
  Object.assign(req.user, pick(req.body, ["name", "phone", "avatar"]));
  await req.user.save();
  ok(res, pub(req.user));
}));

r.put("/password", protect, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const u = await User.findById(req.user._id).select("+password");
  if (!(await bcrypt.compare(currentPassword || "", u.password))) throw new ApiError(400, "Current password is incorrect");
  if (!newPassword || newPassword.length < 6) throw new ApiError(400, "New password must be at least 6 characters");
  u.password = await bcrypt.hash(newPassword, 10);
  await u.save();
  ok(res, { message: "Password updated" });
}));

r.post("/forgot-password", asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email || "").toLowerCase() });
  if (user) {
    const token = crypto.randomBytes(24).toString("hex");
    user.resetTokenHash = crypto.createHash("sha256").update(token).digest("hex");
    user.resetTokenExpires = Date.now() + 3600000;
    await user.save();
    console.log(`[VENDORA] Password reset link for ${user.email}: ${process.env.CLIENT_URL || "http://localhost:5173"}/reset/${token}`);
  }
  ok(res, { message: "If that email exists, a reset link was generated (development: check the server console)." });
}));

r.post("/reset-password/:token", asyncHandler(async (req, res) => {
  const { password } = req.body;
  if (!password || password.length < 6) throw new ApiError(400, "Password must be at least 6 characters");
  const hash = crypto.createHash("sha256").update(req.params.token).digest("hex");
  const user = await User.findOne({ resetTokenHash: hash, resetTokenExpires: { $gt: Date.now() } });
  if (!user) throw new ApiError(400, "Reset link is invalid or expired");
  user.password = await bcrypt.hash(password, 10);
  user.resetTokenHash = undefined; user.resetTokenExpires = undefined;
  await user.save();
  ok(res, { message: "Password updated. You can log in now." });
}));

export default r;
