// src/services/commandHandlers.js
const Alert = require("../models/Alert");
const User  = require("../models/User");
const { getPrice, resolveCoinId, formatPrice } = require("./priceService");

const FREE_LIMIT = parseInt(process.env.FREE_ALERT_LIMIT || "2");

// ── /start ────────────────────────────────────────────────────────────────────
async function handleStart(bot, msg) {
  const { id: chatId, first_name, username } = msg.chat;
  await User.upsert(chatId, { username, firstName: first_name });

  const welcome =
    `👋 *Welcome to CryptoAlertBot!*\n\n` +
    `Track crypto prices and get instant alerts — right here in Telegram.\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📌 *Commands*\n\n` +
    `💰 \`/price <coin>\`\n` +
    `   Get real-time price\n` +
    `   _e.g. /price btc_\n\n` +
    `🔔 \`/alert <coin> <price>\`\n` +
    `   Set a price alert\n` +
    `   _e.g. /alert eth 3500_\n\n` +
    `📋 \`/myalerts\`\n` +
    `   View your active alerts\n\n` +
    `🗑 \`/delete <coin>\`\n` +
    `   Remove an alert\n` +
    `   _e.g. /delete btc_\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🆓 Free plan: *${FREE_LIMIT} alerts* max\n\n` +
    `_Prices powered by CoinGecko_ 🦎`;

  await bot.sendMessage(chatId, welcome, { parse_mode: "Markdown" });
}

// ── /price <coin> ─────────────────────────────────────────────────────────────
async function handlePrice(bot, msg, ticker) {
  const chatId = msg.chat.id;

  if (!ticker) {
    return bot.sendMessage(chatId, "⚠️ Usage: `/price btc`", { parse_mode: "Markdown" });
  }

  const loadingMsg = await bot.sendMessage(chatId, "🔍 Fetching price...");

  const result = await getPrice(ticker);

  await bot.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

  if (!result) {
    return bot.sendMessage(
      chatId,
      `❌ Coin *${ticker.toUpperCase()}* not found.\n\nTip: Use the ticker symbol (e.g. \`btc\`, \`eth\`, \`sol\`).`,
      { parse_mode: "Markdown" }
    );
  }

  const { coinId, price } = result;
  const displayName = coinId.charAt(0).toUpperCase() + coinId.slice(1);

  const reply =
    `💰 *${ticker.toUpperCase()} Price*\n\n` +
    `📊 ${displayName}: *${formatPrice(price)}*\n\n` +
    `_Updated just now · CoinGecko_`;

  const opts = {
    parse_mode: "Markdown",
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: `🔔 Set Alert for ${ticker.toUpperCase()}`,
            callback_data: `setalert_${ticker.toLowerCase()}`,
          },
        ],
      ],
    },
  };

  await bot.sendMessage(chatId, reply, opts);
}

// ── /alert <coin> <price> ─────────────────────────────────────────────────────
async function handleAlert(bot, msg, ticker, rawTarget) {
  const chatId = msg.chat.id;

  if (!ticker || !rawTarget) {
    return bot.sendMessage(chatId, "⚠️ Usage: `/alert btc 70000`", { parse_mode: "Markdown" });
  }

  const targetPrice = parseFloat(rawTarget);
  if (isNaN(targetPrice) || targetPrice <= 0) {
    return bot.sendMessage(chatId, "❌ Invalid price. Use a positive number.");
  }

  // Check free tier limit
  const user = await User.upsert(chatId);
  const alertCount = await Alert.countDocuments({ chatId });

  if (!user.isPremium && alertCount >= FREE_LIMIT) {
    return bot.sendMessage(
      chatId,
      `🚫 *Free plan limit reached!*\n\n` +
        `You have ${alertCount}/${FREE_LIMIT} alerts.\n` +
        `Delete one with \`/delete <coin>\` to make room.\n\n` +
        `_💎 Premium users get unlimited alerts._`,
      { parse_mode: "Markdown" }
    );
  }

  // Resolve coin
  const loadingMsg = await bot.sendMessage(chatId, "⏳ Validating coin...");
  const coinId = await resolveCoinId(ticker);
  await bot.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

  if (!coinId) {
    return bot.sendMessage(
      chatId,
      `❌ Coin *${ticker.toUpperCase()}* not found.\n\nCheck the ticker and try again.`,
      { parse_mode: "Markdown" }
    );
  }

  // Get current price to determine direction
  const result = await getPrice(ticker);
  const currentPrice = result?.price;
  const direction = currentPrice && currentPrice < targetPrice ? "above" : "below";

  try {
    await Alert.findOneAndUpdate(
      { chatId, coin: coinId },
      {
        chatId,
        coin: coinId,
        ticker: ticker.toUpperCase(),
        targetPrice,
        direction,
        triggered: false,
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    return bot.sendMessage(chatId, "❌ Failed to save alert. Please try again.");
  }

  const arrow = direction === "above" ? "📈" : "📉";
  const currentStr = currentPrice ? ` _(now ${formatPrice(currentPrice)})_` : "";

  const reply =
    `✅ *Alert Set!*\n\n` +
    `🪙 Coin:   *${ticker.toUpperCase()}*\n` +
    `🎯 Target: *${formatPrice(targetPrice)}*\n` +
    `${arrow} Alert when: *price goes ${direction}* target\n` +
    `${currentStr}\n\n` +
    `_You'll be notified automatically._`;

  await bot.sendMessage(chatId, reply, { parse_mode: "Markdown" });
}

// ── /myalerts ─────────────────────────────────────────────────────────────────
async function handleMyAlerts(bot, msg) {
  const chatId = msg.chat.id;
  const alerts = await Alert.find({ chatId, triggered: false }).sort({ createdAt: -1 });

  if (!alerts.length) {
    return bot.sendMessage(
      chatId,
      `📭 *No active alerts.*\n\nSet one with \`/alert btc 70000\``,
      { parse_mode: "Markdown" }
    );
  }

  const lines = alerts.map((a, i) => {
    const arrow = a.direction === "above" ? "📈" : "📉";
    return (
      `${i + 1}. ${arrow} *${a.ticker}* → ${formatPrice(a.targetPrice)} _(${a.direction})_`
    );
  });

  const user = await User.upsert(chatId);
  const limitLine = user.isPremium
    ? `💎 Premium — unlimited alerts`
    : `🆓 Free plan: ${alerts.length}/${FREE_LIMIT} alerts used`;

  const reply =
    `📋 *Your Active Alerts* (${alerts.length})\n\n` +
    lines.join("\n") +
    `\n\n${limitLine}\n\n` +
    `_Use /delete <coin> to remove one_`;

  await bot.sendMessage(chatId, reply, { parse_mode: "Markdown" });
}

// ── /delete <coin> ────────────────────────────────────────────────────────────
async function handleDelete(bot, msg, ticker) {
  const chatId = msg.chat.id;

  if (!ticker) {
    return bot.sendMessage(chatId, "⚠️ Usage: `/delete btc`", { parse_mode: "Markdown" });
  }

  const coinId = await resolveCoinId(ticker);
  if (!coinId) {
    return bot.sendMessage(chatId, `❌ Coin *${ticker.toUpperCase()}* not found.`, {
      parse_mode: "Markdown",
    });
  }

  const deleted = await Alert.findOneAndDelete({ chatId, coin: coinId });

  if (!deleted) {
    return bot.sendMessage(
      chatId,
      `⚠️ No alert found for *${ticker.toUpperCase()}*.\n\nCheck /myalerts.`,
      { parse_mode: "Markdown" }
    );
  }

  await bot.sendMessage(
    chatId,
    `🗑 Alert for *${ticker.toUpperCase()}* removed successfully.`,
    { parse_mode: "Markdown" }
  );
}

module.exports = { handleStart, handlePrice, handleAlert, handleMyAlerts, handleDelete };
