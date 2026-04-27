// src/db.js
const mongoose = require("mongoose");
const logger = require("./utils/logger");

let isConnected = false;

async function connectDB() {
  if (isConnected) return;

  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });

    isConnected = true;
    logger.info("✅ MongoDB connected");

    mongoose.connection.on("disconnected", () => {
      logger.warn("⚠️  MongoDB disconnected. Reconnecting...");
      isConnected = false;
      setTimeout(connectDB, 5000);
    });

    mongoose.connection.on("error", (err) => {
      logger.error("MongoDB error:", err);
    });
  } catch (err) {
    logger.error("❌ MongoDB connection failed:", err.message);
    process.exit(1);
  }
}

module.exports = { connectDB };
