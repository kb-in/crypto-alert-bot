// src/models/User.js
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    chatId: { type: Number, required: true, unique: true },
    username: { type: String, default: null },
    firstName: { type: String, default: null },
    isPremium: { type: Boolean, default: false },
    commandCount: { type: Number, default: 0 },
    lastCommandAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Upsert helper — creates user if not exists
userSchema.statics.upsert = async function (chatId, extras = {}) {
  return this.findOneAndUpdate(
    { chatId },
    { $setOnInsert: { chatId, ...extras } },
    { upsert: true, new: true }
  );
};

module.exports = mongoose.model("User", userSchema);
