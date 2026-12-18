import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { protect } from "../middleware/auth.js";
import { ApiError, ok } from "../utils/helpers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = path.join(__dirname, "../uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, f, cb) => cb(null, UPLOAD_DIR),
  filename: (req, f, cb) => cb(null, Date.now() + "-" + Math.round(Math.random() * 1e6) + path.extname(f.originalname).toLowerCase()),
});
const upload = multer({
  storage, limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, f, cb) => (/^image\/(jpe?g|png|webp|gif)$/.test(f.mimetype) ? cb(null, true) : cb(new ApiError(400, "Only JPG, PNG, WEBP or GIF images are allowed"))),
});

const r = Router();
r.post("/", protect, upload.single("image"), (req, res) => {
  if (!req.file) throw new ApiError(400, "No file uploaded");
  ok(res, { url: `/uploads/${req.file.filename}` });
});
export default r;
