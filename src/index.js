// src/index.js
"use strict";

// ── Load env vars first ───────────────────────────────────────────────────────
require("fs").mkdirSync("logs", { recursive: true });
const dotenvPath = require("path").resolve(__dirname, "../.env");
try { require("fs").accessSync(dotenvPath); require("dotenv").config({ path: dotenvPath }); }
catch { /* .env not present — rely on real env vars (Railway, etc.) */ }

const TelegramBot = require("node-telegram-bot-api");
const { connectDB }    = require("./db");
const { runWorker }    = require("./services/alertWorker");
const { isRateLimited } = require("./middlewares/rateLimit");
const logger           = require("./utils/logger");
const {
  handleStart,
  handlePrice,
  handleAlert,
  handleMyAlerts,
  handleDelete,
} = require("./services/commandHandlers");

// ── Validate required env vars ────────────────────────────────────────────────
const BOT_TOKEN  = process.env.TELEGRAM_BOT_TOKEN;
const MONGO_URI  = process.env.MONGODB_URI;

if (!BOT_TOKEN) { logger.error("TELEGRAM_BOT_TOKEN is not set"); process.exit(1); }
if (!MONGO_URI)  { logger.error("MONGODB_URI is not set");        process.exit(1); }

// ── Bootstrap ─────────────────────────────────────────────────────────────────
(async () => {
  await connectDB();

  const bot = new TelegramBot(BOT_TOKEN, { polling: true });
  logger.info("🤖 Bot is running in polling mode");

  // ── Rate-limit guard ─────────────────────────────────────────────────────────
  function guard(chatId) {
    if (isRateLimited(chatId)) {
      bot.sendMessage(
        chatId,
        "⏳ *Slow down!* You're sending commands too fast.\nPlease wait a moment.",
        { parse_mode: "Markdown" }
      );
      return true;
    }
    return false;
  }

  // ── /start ───────────────────────────────────────────────────────────────────
  bot.onText(/\/start/, async (msg) => {
    if (guard(msg.chat.id)) return;
    try { await handleStart(bot, msg); }
    catch (e) { logger.error("/start error:", e.message); }
  });

  // ── /price <coin> ────────────────────────────────────────────────────────────
  bot.onText(/\/price(?:\s+(\S+))?/, async (msg, match) => {
    if (guard(msg.chat.id)) return;
    try { await handlePrice(bot, msg, match[1]?.toLowerCase()); }
    catch (e) { logger.error("/price error:", e.message); }
  });

  // ── /alert <coin> <price> ─────────────────────────────────────────────────────
  bot.onText(/\/alert(?:\s+(\S+))?(?:\s+(\S+))?/, async (msg, match) => {
    if (guard(msg.chat.id)) return;
    try { await handleAlert(bot, msg, match[1]?.toLowerCase(), match[2]); }
    catch (e) { logger.error("/alert error:", e.message); }
  });

  // ── /myalerts ─────────────────────────────────────────────────────────────────
  bot.onText(/\/myalerts/, async (msg) => {
    if (guard(msg.chat.id)) return;
    try { await handleMyAlerts(bot, msg); }
    catch (e) { logger.error("/myalerts error:", e.message); }
  });

  // ── /delete <coin> ────────────────────────────────────────────────────────────
  bot.onText(/\/delete(?:\s+(\S+))?/, async (msg, match) => {
    if (guard(msg.chat.id)) return;
    try { await handleDelete(bot, msg, match[1]?.toLowerCase()); }
    catch (e) { logger.error("/delete error:", e.message); }
  });

  // ── Inline button: "Set Alert for XYZ" ────────────────────────────────────────
  bot.on("callback_query", async (query) => {
    const chatId = query.message.chat.id;
    if (guard(chatId)) return;

    await bot.answerCallbackQuery(query.id);

    if (query.data?.startsWith("setalert_")) {
      const ticker = query.data.replace("setalert_", "");
      await bot.sendMessage(
        chatId,
        `📝 To set an alert for *${ticker.toUpperCase()}*, reply with:\n\n` +
          `\`/alert ${ticker} <your target price>\`\n\n` +
          `_Example: /alert ${ticker} 50000_`,
        { parse_mode: "Markdown" }
      );
    }
  });

  // ── Unknown commands ──────────────────────────────────────────────────────────
  bot.on("message", async (msg) => {
    if (!msg.text || msg.text.startsWith("/")) return;
    // Ignore plain text (not a command) silently
  });

  // ── Polling errors ────────────────────────────────────────────────────────────
  bot.on("polling_error", (err) => {
    logger.error("Polling error:", err.message);
  });

  // ── Start background alert worker ─────────────────────────────────────────────
  await runWorker(bot);

  // ── Graceful shutdown ─────────────────────────────────────────────────────────
  const shutdown = async (signal) => {
    logger.info(`${signal} received — shutting down...`);
    await bot.stopPolling();
    process.exit(0);
  };
  process.on("SIGINT",  () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
})();
