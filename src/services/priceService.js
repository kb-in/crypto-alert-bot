// src/services/priceService.js
const axios = require("axios");
const logger = require("../utils/logger");

const BASE_URL = "https://api.coingecko.com/api/v3";

// In-memory coin ID cache: ticker → coingecko_id
const coinCache = new Map();
// In-memory price cache: coingecko_id → { price, fetchedAt }
const priceCache = new Map();
const PRICE_TTL_MS = 20_000; // 20s cache to avoid API hammering

// ── Resolve ticker → CoinGecko ID ────────────────────────────────────────────
async function resolveCoinId(ticker) {
  const key = ticker.toLowerCase();
  if (coinCache.has(key)) return coinCache.get(key);

  try {
    const { data } = await axios.get(`${BASE_URL}/coins/list`, {
      timeout: 10_000,
    });

    for (const coin of data) {
      coinCache.set(coin.symbol.toLowerCase(), coin.id);
    }

    return coinCache.get(key) || null;
  } catch (err) {
    logger.error("resolveCoinId error:", err.message);
    return null;
  }
}

// ── Fetch price for a single coin ─────────────────────────────────────────────
async function getPrice(ticker) {
  const coinId = await resolveCoinId(ticker);
  if (!coinId) return null;

  const cached = priceCache.get(coinId);
  if (cached && Date.now() - cached.fetchedAt < PRICE_TTL_MS) {
    return { coinId, price: cached.price };
  }

  try {
    const { data } = await axios.get(`${BASE_URL}/simple/price`, {
      params: { ids: coinId, vs_currencies: "usd" },
      timeout: 10_000,
    });

    const price = data[coinId]?.usd;
    if (price === undefined) return null;

    priceCache.set(coinId, { price, fetchedAt: Date.now() });
    return { coinId, price };
  } catch (err) {
    logger.error(`getPrice(${ticker}) error:`, err.message);
    return null;
  }
}

// ── Batch fetch prices for multiple coin IDs ──────────────────────────────────
async function getBatchPrices(coinIds) {
  if (!coinIds.length) return {};

  // Use cached values where still fresh
  const toFetch = coinIds.filter((id) => {
    const c = priceCache.get(id);
    return !c || Date.now() - c.fetchedAt >= PRICE_TTL_MS;
  });

  if (toFetch.length) {
    try {
      const { data } = await axios.get(`${BASE_URL}/simple/price`, {
        params: { ids: toFetch.join(","), vs_currencies: "usd" },
        timeout: 10_000,
      });

      for (const [id, val] of Object.entries(data)) {
        priceCache.set(id, { price: val.usd, fetchedAt: Date.now() });
      }
    } catch (err) {
      logger.error("getBatchPrices error:", err.message);
    }
  }

  const result = {};
  for (const id of coinIds) {
    const c = priceCache.get(id);
    if (c) result[id] = c.price;
  }
  return result;
}

// ── Format price for display ──────────────────────────────────────────────────
function formatPrice(price) {
  if (price >= 1000) return `$${price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (price >= 1)    return `$${price.toFixed(4)}`;
  return `$${price.toFixed(8)}`;
}

module.exports = { resolveCoinId, getPrice, getBatchPrices, formatPrice };
