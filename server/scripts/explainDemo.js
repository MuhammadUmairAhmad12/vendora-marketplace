import "dotenv/config";
import mongoose from "mongoose";
import { Product, SubOrder, Category } from "../models/index.js";

await mongoose.connect(process.env.MONGO_URI);
await Product.syncIndexes(); await SubOrder.syncIndexes();
const show = async (label, query) => {
  const e = await query.explain("executionStats"); const s = e.executionStats;
  const stage = JSON.stringify(e.queryPlanner.winningPlan).match(/"stage":"(\w+)"/g)?.map((x) => x.slice(9, -1)).join(" > ");
  console.log(`${label.padEnd(34)} plan: ${stage}\n${"".padEnd(34)} docsExamined: ${s.totalDocsExamined} | keysExamined: ${s.totalKeysExamined} | returned: ${s.nReturned} | ${s.executionTimeMillis} ms\n`);
};
const cat = await Category.findOne();
const f = { status: "approved", isActive: true, categoryId: cat._id, price: { $lte: 10000 } };
await show("Product filter WITH compound index", Product.find(f));
await show("Product filter FORCED collection scan", Product.find(f).hint({ $natural: 1 }));
await show("Text search (text index)", Product.find({ $text: { $search: "wireless" } }));
const sid = (await SubOrder.findOne()).sellerId;
await show("Seller orders WITH index", SubOrder.find({ sellerId: sid, status: "delivered" }).sort({ createdAt: -1 }));
await show("Seller orders FORCED collection scan", SubOrder.find({ sellerId: sid, status: "delivered" }).sort({ createdAt: -1 }).hint({ $natural: 1 }));
await mongoose.disconnect();
