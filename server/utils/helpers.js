import { ActivityLog, Notification } from "../models/index.js";

export class ApiError extends Error {
  constructor(status, message) { super(message); this.statusCode = status; }
}
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const ok = (res, data, extra = {}, status = 200) => res.status(status).json({ success: true, data, ...extra });
export const paginate = (req, def = 12) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || def, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
};
export const pageMeta = (page, limit, total) => ({ pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 } });
export const logActivity = (req, action, entity, entityId, meta = {}) =>
  ActivityLog.create({ userId: req.user?._id, action, entity, entityId, meta, ip: req.ip }).catch(() => {});
export const notify = async (userId, title, message, link = "", type = "info", opts = {}) => {
  try { await Notification.create([{ userId, title, message, link, type }], opts); }
  catch (e) { if (opts.session) throw e; }
};
export const effectivePrice = (p) => (p.discountPrice && p.discountPrice < p.price ? p.discountPrice : p.price);
export const slug = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
export const slugify = (s) => slug(s) + "-" + Math.random().toString(36).slice(2, 6);
export const round2 = (n) => Math.round(n * 100) / 100;
export const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
export const rx = (q) => new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
