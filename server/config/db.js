import mongoose from "mongoose";
const connectDB = async () => {
  try {
    const c = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB connected: ${c.connection.host} / ${c.connection.name}`);
  } catch (e) {
    console.error("MongoDB connection failed:", e.message);
    process.exit(1);
  }
};
export default connectDB;
