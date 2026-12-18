import { Routes, Route } from "react-router-dom";
import { LayoutDashboard, Package, ShoppingBag, Boxes, Wallet, Store, MessageSquare, RotateCcw, Users, UserCheck, Tag, Percent, Settings, ScrollText, Star, Layers, LifeBuoy } from "lucide-react";
import RequireAuth from "./routes/guards";
import StoreLayout from "./layouts/StoreLayout";
import DashboardLayout from "./layouts/DashboardLayout";
import Home from "./pages/customer/Home";
import { Products, ProductDetail, Shops, ShopPage, Compare, Policy } from "./pages/customer/Catalog";
import { Cart, Checkout, Orders, OrderDetail, Wishlist } from "./pages/customer/Shopping";
import { Account, Support } from "./pages/customer/Account";
import { Login, Register, Forgot, Reset } from "./pages/customer/Auth";
import * as S from "./pages/seller/SellerPages";
import * as A from "./pages/admin/AdminPages";

const sellerLinks = [["", "Overview", LayoutDashboard], ["products", "Products", Package], ["orders", "Orders", ShoppingBag], ["inventory", "Inventory", Boxes], ["returns", "Returns", RotateCcw], ["reviews", "Reviews", Star], ["payouts", "Earnings and Payouts", Wallet], ["shop", "Shop Settings", Store], ["support", "Support", LifeBuoy]];
const adminLinks = [["", "Dashboard", LayoutDashboard], ["sellers", "Sellers", UserCheck], ["users", "Customers", Users], ["products", "Products", Package], ["categories", "Categories", Layers], ["orders", "Orders", ShoppingBag], ["returns", "Returns and Refunds", RotateCcw], ["finance", "Commission and Payouts", Wallet], ["coupons", "Coupons", Percent], ["reviews", "Reviews", Star], ["support", "Support", MessageSquare], ["logs", "Activity Logs", ScrollText], ["settings", "Settings", Settings]];
const cust = (el) => <RequireAuth roles={["customer"]}>{el}</RequireAuth>;

export default function App() {
  return (
    <Routes>
      <Route element={<StoreLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/products" element={<Products />} />
        <Route path="/products/:id" element={<ProductDetail />} />
        <Route path="/shops" element={<Shops />} />
        <Route path="/shop/:slug" element={<ShopPage />} />
        <Route path="/compare" element={<Compare />} />
        <Route path="/page/:key" element={<Policy />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset/:token" element={<Reset />} />
        <Route path="/cart" element={cust(<Cart />)} />
        <Route path="/checkout" element={cust(<Checkout />)} />
        <Route path="/orders" element={cust(<Orders />)} />
        <Route path="/orders/:id" element={cust(<OrderDetail />)} />
        <Route path="/wishlist" element={cust(<Wishlist />)} />
        <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
        <Route path="/support" element={<RequireAuth><Support /></RequireAuth>} />
        <Route path="*" element={<p className="text-center py-20 text-gray-500">Page not found</p>} />
      </Route>
      <Route path="/seller" element={<RequireAuth roles={["seller"]}><DashboardLayout title="Seller Dashboard" base="/seller" links={sellerLinks} /></RequireAuth>}>
        <Route index element={<S.SellerDashboard />} />
        <Route path="products" element={<S.SellerProducts />} />
        <Route path="orders" element={<S.SellerOrders />} />
        <Route path="inventory" element={<S.SellerInventory />} />
        <Route path="returns" element={<S.SellerReturns />} />
        <Route path="reviews" element={<S.SellerReviews />} />
        <Route path="payouts" element={<S.SellerPayouts />} />
        <Route path="shop" element={<S.ShopSettings />} />
        <Route path="support" element={<Support embedded />} />
      </Route>
      <Route path="/admin" element={<RequireAuth roles={["admin"]}><DashboardLayout title="Super Admin" base="/admin" links={adminLinks} /></RequireAuth>}>
        <Route index element={<A.AdminDashboard />} />
        <Route path="sellers" element={<A.AdminSellers />} />
        <Route path="users" element={<A.AdminUsers />} />
        <Route path="products" element={<A.AdminProducts />} />
        <Route path="categories" element={<A.AdminCategories />} />
        <Route path="orders" element={<A.AdminOrders />} />
        <Route path="returns" element={<A.AdminReturns />} />
        <Route path="finance" element={<A.AdminFinance />} />
        <Route path="coupons" element={<A.AdminCoupons />} />
        <Route path="reviews" element={<A.AdminReviews />} />
        <Route path="support" element={<Support embedded />} />
        <Route path="logs" element={<A.AdminLogs />} />
        <Route path="settings" element={<A.AdminSettings />} />
      </Route>
    </Routes>
  );
}
