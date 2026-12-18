import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import { notFound, errorHandler } from "./middleware/errorHandler.js";
import authRoutes from "./routes/auth.js";
import uploadRoutes, { UPLOAD_DIR } from "./routes/upload.js";
import { categoriesRouter, productsRouter, shopsRouter, settingsRouter } from "./routes/catalog.js";
import { cartRouter, wishlistRouter, addressRouter, notificationRouter, supportRouter } from "./routes/shopper.js";
import { ordersRouter, paymentsRouter } from "./routes/orders.js";
import reviewRoutes from "./routes/reviews.js";
import sellerRoutes from "./routes/seller.js";
import adminRoutes from "./routes/admin.js";
import analyticsRoutes from "./routes/analytics.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: process.env.CLIENT_URL || true, credentials: true }));
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV === "development") app.use(morgan("dev"));

const limiter = (max) => rateLimit({ windowMs: 15 * 60 * 1000, max, standardHeaders: true, legacyHeaders: false, message: { success: false, message: "Too many requests, please try again later." } });
app.use("/api", limiter(1000));
app.use("/api/auth/login", limiter(30));
app.use("/api/auth/register", limiter(30));
app.use("/uploads", express.static(UPLOAD_DIR));

app.get("/api/health", (req, res) => {
  const states = ["disconnected", "connected", "connecting", "disconnecting"];
  res.json({ success: true, app: "VENDORA API", environment: process.env.NODE_ENV, database: states[mongoose.connection.readyState], time: new Date().toISOString() });
});

app.use("/api/auth", authRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/categories", categoriesRouter);
app.use("/api/products", productsRouter);
app.use("/api/shops", shopsRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/cart", cartRouter);
app.use("/api/wishlist", wishlistRouter);
app.use("/api/addresses", addressRouter);
app.use("/api/notifications", notificationRouter);
app.use("/api/support", supportRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/reviews", reviewRoutes);
app.use("/api/seller", sellerRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/analytics", analyticsRoutes);

if (process.env.NODE_ENV === "production") {
  const dist = path.join(__dirname, "../client/dist");
  app.use(express.static(dist));
  app.get(/^\/(?!api|uploads).*/, (req, res) => res.sendFile(path.join(dist, "index.html")));
}
app.use(notFound);
app.use(errorHandler);
export default app;
