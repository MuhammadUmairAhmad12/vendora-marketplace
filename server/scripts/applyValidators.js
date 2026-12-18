import "dotenv/config";
import mongoose from "mongoose";
import * as M from "../models/index.js";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;
for (const m of [

  //collections
  M.User, M.Product, M.Order, M.Payment, M.Coupon]) { await m.createCollection().catch(() => {}); await m.syncIndexes(); }

const num = { bsonType: ["double", "int", "long", "decimal"] };
const schemas = {
  users: { required: ["name", "email", "role"], properties: { email: { 
    //validations

    bsonType: "string", pattern: "^\\S+@\\S+\\.\\S+$" }, role: { enum: ["customer", "seller", "admin"] } } },
  products: { 
    
    
    required: ["sellerId", "name", "price", "stock"], properties: { name: { bsonType: "string" }, price: { ...num, 
      
      
      minimum: 0 }, stock: { ...num, minimum: 0 }, status: { enum: ["pending", "approved", "rejected"] } } },
  orders: { required: ["orderNumber", "customerId", "paymentMethod"], properties: { paymentMethod: { enum: ["cod", "sandbox"] }, paymentStatus: { 
    
    
    
    enum: ["pending", "paid", "refunded", "failed"] } } },
  payments: { required: ["orderId", "subOrderId", "amount", "method"], properties: { amount: { ...num, minimum: 0 }, status: { enum: ["pending", "paid", "failed", "refunded"] } } },
  coupons: { required: ["code", "type", "value"], properties: { type: { enum: ["percent", "fixed"] }, value: { ...num, minimum: 0 } } },
};
for (const [coll, s] of Object.entries(schemas)) {
  await db.command({ collMod: coll, validator: { 
    

    $jsonSchema: { 
      
      
      bsonType: "object", ...s } }, validationLevel: "moderate", validationAction: "error" });
  console.log("Validator applied:", coll);
}
// demonstrate rejection
try { await db.collection("products").insertOne({ sellerId: new mongoose.Types.ObjectId(), name: "Bad", price: -5, stock: 1 }); }
catch (e) { console.log("Invalid insert correctly rejected:", e.codeName || e.message); }
await mongoose.disconnect();
