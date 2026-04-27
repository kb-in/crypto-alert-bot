// src/middlewares/rateLimit.js
// Simple in-process rate limiter (per chatId)
const WINDOW_MS  = parseInt(process.env.RATE_LIMIT_WINDOW_MS || "60000");
const MAX_CALLS  = parseInt(process.env.RATE_LIMIT_MAX       || "10");

const store = new Map(); // chatId → { count, windowStart }

function isRateLimited(chatId) {
  const now = Date.now();
  const entry = store.get(chatId);

  if (!entry || now - entry.windowStart > WINDOW_MS) {
    store.set(chatId, { count: 1, windowStart: now });
    return false;
  }

  entry.count += 1;
  if (entry.count > MAX_CALLS) return true;

  return false;
}

// Clean up old entries every 5 minutes to avoid memory leaks
setInterval(() => {
  const cutoff = Date.now() - WINDOW_MS;
  for (const [id, entry] of store.entries()) {
    if (entry.windowStart < cutoff) store.delete(id);
  }
}, 5 * 60_000);

module.exports = { isRateLimited };
