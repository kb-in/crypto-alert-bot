// src/models/Alert.js
const mongoose = require("mongoose");

const alertSchema = new mongoose.Schema(
  {
    chatId: { type: Number, required: true, index: true },
    coin: { type: String, required: true },          // e.g. "bitcoin"
    ticker: { type: String, required: true },         // e.g. "BTC"
    targetPrice: { type: Number, required: true },
    direction: {
      type: String,
      enum: ["above", "below"],
      required: true,
    },
    triggered: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Compound index: one alert per user+coin pair
alertSchema.index({ chatId: 1, coin: 1 }, { unique: true });

module.exports = mongoose.model("Alert", alertSchema);
