// src/services/alertWorker.js
const Alert = require("../models/Alert");
const { getBatchPrices, formatPrice } = require("./priceService");
const logger = require("../utils/logger");

const POLL_INTERVAL = parseInt(process.env.POLL_INTERVAL_MS || "30000");

async function runWorker(bot) {
  logger.info(`⏱  Alert worker started — polling every ${POLL_INTERVAL / 1000}s`);

  const tick = async () => {
    try {
      // Load all untriggered alerts
      const alerts = await Alert.find({ triggered: false });
      if (!alerts.length) return;

      // Deduplicate coin IDs for one batch request
      const coinIds = [...new Set(alerts.map((a) => a.coin))];
      const prices = await getBatchPrices(coinIds);

      const toDelete = [];

      for (const alert of alerts) {
        const currentPrice = prices[alert.coin];
        if (currentPrice === undefined) continue;

        const hit =
          (alert.direction === "above" && currentPrice >= alert.targetPrice) ||
          (alert.direction === "below" && currentPrice <= alert.targetPrice);

        if (!hit) continue;

        const arrow = alert.direction === "above" ? "📈" : "📉";
        const msg =
          `🔔 *Alert Triggered!*\n\n` +
          `${arrow} *${alert.ticker.toUpperCase()}* hit your target!\n\n` +
          `🎯 Target:  ${formatPrice(alert.targetPrice)}\n` +
          `💰 Current: ${formatPrice(currentPrice)}\n\n` +
          `_Alert removed automatically._`;

        try {
          await bot.sendMessage(alert.chatId, msg, { parse_mode: "Markdown" });
        } catch (sendErr) {
          logger.warn(`Failed to notify ${alert.chatId}: ${sendErr.message}`);
        }

        toDelete.push(alert._id);
      }

      if (toDelete.length) {
        await Alert.deleteMany({ _id: { $in: toDelete } });
        logger.info(`🗑  Removed ${toDelete.length} triggered alert(s)`);
      }
    } catch (err) {
      logger.error("Alert worker tick error:", err.message);
    }
  };

  // Run immediately, then on interval
  await tick();
  setInterval(tick, POLL_INTERVAL);
}

module.exports = { runWorker };
