import jwt from "jsonwebtoken";
import { User, Seller } from "../models/index.js";
import { ApiError, asyncHandler } from "../utils/helpers.js";

export const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });

export const protect = asyncHandler(async (req, res, next) => {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) throw new ApiError(401, "Not authenticated");
  let decoded;
  try { decoded = jwt.verify(token, process.env.JWT_SECRET); } catch { throw new ApiError(401, "Invalid or expired token"); }
  const user = await User.findById(decoded.id);
  if (!user || !user.isActive) throw new ApiError(401, "Account not available");
  req.user = user;
  next();
});

export const authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : next(new ApiError(403, "Access denied"));

export const sellerOnly = [
  protect,
  authorize("seller"),
  asyncHandler(async (req, res, next) => {
    const s = await Seller.findOne({ userId: req.user._id });
    if (!s) throw new ApiError(403, "Seller profile not found");
    req.seller = s;
    next();
  }),
];
