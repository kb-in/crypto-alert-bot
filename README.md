# 🤖 CryptoAlertBot — Telegram Price Alert Bot

Real-time crypto price checks and custom price alerts — delivered directly to Telegram.

---

## 📁 Project Structure

```
crypto-alert-bot/
├── src/
│   ├── index.js                    # Entry point & bot setup
│   ├── db.js                       # MongoDB connection
│   ├── models/
│   │   ├── Alert.js                # Alert schema
│   │   └── User.js                 # User schema (with premium flag)
│   ├── services/
│   │   ├── priceService.js         # CoinGecko API + caching
│   │   ├── alertWorker.js          # Background price checker
│   │   └── commandHandlers.js      # /start /price /alert etc.
│   ├── middlewares/
│   │   └── rateLimit.js            # Per-user rate limiting
│   └── utils/
│       └── logger.js               # Winston logger
├── .env.example                    # Environment variable template
├── .gitignore
├── package.json
├── railway.json                    # Railway deploy config
└── README.md
```

---

## ⚙️ Commands

| Command | Description |
|---|---|
| `/start` | Welcome message + command list |
| `/price btc` | Real-time price of any coin |
| `/alert btc 70000` | Alert when BTC hits $70,000 |
| `/myalerts` | List your active alerts |
| `/delete btc` | Remove alert for a coin |

---

## 🚀 Local Setup

### 1. Clone and install

```bash
git clone https://github.com/yourname/crypto-alert-bot.git
cd crypto-alert-bot
npm install
```

### 2. Create your Telegram bot

1. Open Telegram → search `@BotFather`
2. Send `/newbot` → follow prompts
3. Copy the **bot token** you receive

### 3. Set up MongoDB (free)

1. Go to [mongodb.com/cloud/atlas](https://mongodb.com/cloud/atlas)
2. Create a free cluster (M0 — always free)
3. Create a database user with a password
4. Whitelist `0.0.0.0/0` in Network Access
5. Click **Connect** → **Drivers** → copy the URI

### 4. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
TELEGRAM_BOT_TOKEN=1234567890:ABCDEFabcdef...
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/crypto-alerts
NODE_ENV=development
POLL_INTERVAL_MS=30000
FREE_ALERT_LIMIT=2
RATE_LIMIT_MAX=10
```

### 5. Run locally

```bash
# Normal
npm start

# With auto-restart on file changes
npm run dev
```

You should see:
```
[INFO] ✅ MongoDB connected
[INFO] 🤖 Bot is running in polling mode
[INFO] ⏱  Alert worker started — polling every 30s
```

---

## ☁️ Deploy for Free on Railway

Railway gives you **500 free hours/month** — enough for one always-on bot.

### Step 1 — Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
gh repo create crypto-alert-bot --public --push
# or push manually to github.com
```

### Step 2 — Create Railway project

1. Go to [railway.app](https://railway.app) → **Log in with GitHub**
2. Click **New Project** → **Deploy from GitHub repo**
3. Select your `crypto-alert-bot` repo
4. Railway auto-detects Node.js → click **Deploy**

### Step 3 — Add environment variables

In Railway dashboard → your service → **Variables** tab:

```
TELEGRAM_BOT_TOKEN   = your_bot_token
MONGODB_URI          = your_mongodb_uri
NODE_ENV             = production
POLL_INTERVAL_MS     = 30000
FREE_ALERT_LIMIT     = 2
RATE_LIMIT_MAX       = 10
```

### Step 4 — Done! 🎉

Railway will redeploy automatically. Your bot is live 24/7.

Check logs under **Deployments → View Logs**.

---

## 🖥️ Deploy on a VPS (Alternative)

Works on any Ubuntu/Debian VPS (DigitalOcean, Hetzner, etc.)

```bash
# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Clone project
git clone https://github.com/yourname/crypto-alert-bot.git
cd crypto-alert-bot
npm install --production

# Set env vars
cp .env.example .env
nano .env   # fill in your values

# Run with PM2 (process manager)
sudo npm install -g pm2
pm2 start src/index.js --name crypto-bot
pm2 save
pm2 startup   # auto-start on reboot
```

---

## 💎 Upgrading a User to Premium

Connect to MongoDB and run:

```js
db.users.updateOne(
  { chatId: 123456789 },
  { $set: { isPremium: true } }
)
```

Premium users bypass the free alert limit.

---

## 🔧 Configuration Reference

| Variable | Default | Description |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | — | Required. From @BotFather |
| `MONGODB_URI` | — | Required. MongoDB connection string |
| `POLL_INTERVAL_MS` | `30000` | How often to check prices (ms) |
| `FREE_ALERT_LIMIT` | `2` | Max alerts for free users |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window (ms) |
| `RATE_LIMIT_MAX` | `10` | Max commands per window |

---

## 🧠 Architecture Notes

- **Price caching**: Prices are cached for 20s to prevent hammering CoinGecko's free tier
- **Batch fetching**: The worker fetches all coin prices in one API call per tick
- **Coin resolution**: Ticker → CoinGecko ID map is built once and cached in memory
- **Alert direction**: Automatically detected (above/below current price) when alert is set
- **Duplicate alerts**: Setting a new alert for the same coin replaces the old one (upsert)

---

## 📜 License

MIT
