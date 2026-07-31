


# Job Application Automation Bot 🤖

Automated job application bot for **Indeed**, **LinkedIn**, and **Naukri** — controlled via Telegram.

## How It Works

```
You ↔ Telegram Bot (control panel)
         ↓
   Job Automation Engine (Puppeteer)
         ↓
   ┌─────┬──────────┬────────┐
   │Indeed│ LinkedIn │ Naukri │
   └─────┴──────────┴────────┘
         ↓
   Application Tracker (JSON DB)
         ↓
   Status Reports → Telegram
```

1. **Set up your profile** — name, email, phone, skills, resume
2. **Configure job search** — keywords, location, platform
3. **Launch automation** — the bot auto-applies while you relax
4. **Get real-time updates** — notifications for each application

## Features

- 🤖 **Telegram control panel** — manage everything from your phone
- 🔍 **Multi-platform** — Indeed, LinkedIn (Easy Apply), Naukri
- 🕵️ **Stealth mode** — anti-detection with puppeteer-stealth
- 📄 **Resume upload** — upload via Telegram or place in data/resumes/
- 📊 **Application tracking** — deduplication, stats, history
- 🔔 **Real-time notifications** — updates as applications are submitted
- 🛑 **Stop command** — cancel automation mid-run

## Quick Start

### 1. Create a Telegram Bot

1. Open Telegram and search for **@BotFather**
2. Send `/newbot` and follow the prompts
3. Copy the **bot token** you receive

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your:
- Telegram bot token & your chat ID
- Platform credentials (LinkedIn, Indeed, Naukri)
- Automation settings

### 3. Install Dependencies

```bash
npm install
```

> ⚠️ Puppeteer will download Chromium (~170MB) on first install.

### 4. Run the Bot

```bash
# Development (auto-restart on file changes)
npm run dev

# Production
npm start
```

### 5. Use It!

Open Telegram, search for your bot, and send `/start`!

## Commands

| Command    | Description                        |
|:-----------|:-----------------------------------|
| `/start`   | Dashboard & quick actions          |
| `/profile` | Setup your job profile             |
| `/search`  | Configure job search parameters    |
| `/apply`   | Start auto-applying to jobs        |
| `/boost`   | Refresh Naukri profile ranking     |
| `/export`  | Download CSV of all applications   |
| `/status`  | View application statistics        |
| `/history` | View recent applications           |
| `/stop`    | Stop running automation            |
| `/help`    | Show help message                  |

## Workflow

```
/start → See dashboard
    ↓
/profile → Enter name, email, phone, skills, upload resume
    ↓
/search → Select platform, enter keywords & location
    ↓
/apply → Confirm & start automation
    ↓
Bot applies to jobs → sends you updates in real-time
    ↓
/status → View stats | /history → View recent
```

## Project Structure

```
├── .env                              # Credentials (create from .env.example)
├── .env.example                      # Environment template
├── package.json                      # Dependencies & scripts
├── README.md                         # This file
├── src/
│   ├── index.js                      # Bot entry point
│   ├── config.js                     # Environment config loader
│   ├── bot/
│   │   ├── commands.js               # All command handlers
│   │   ├── menus.js                  # Inline keyboard definitions
│   │   └── scenes/
│   │       ├── profileScene.js       # Profile setup wizard
│   │       ├── searchScene.js        # Search config wizard
│   │       └── applyScene.js         # Apply trigger & progress
│   ├── services/
│   │   ├── profileStore.js           # User profile storage
│   │   ├── applicationStore.js       # Application tracking
│   │   └── notifier.js               # Telegram notifications
│   ├── automation/
│   │   ├── browser.js                # Puppeteer browser manager
│   │   ├── indeed.js                 # Indeed automation
│   │   ├── linkedin.js               # LinkedIn Easy Apply
│   │   └── naukri.js                 # Naukri automation
│   └── utils/
│       └── logger.js                 # Timestamped console logger
└── data/                             # Auto-created
    ├── profile.json                  # Your job profile
    ├── applications.json             # Application history
    ├── search_config.json            # Saved search config
    ├── resumes/                      # Uploaded resumes
    ├── cookies/                      # Session cookies
    └── screenshots/                  # Error screenshots
```

## Platform Notes

### Indeed
- Supports "Easy Apply" jobs
- Login optional but recommended for better results
- Job search uses keyword + location

### LinkedIn
- **Easy Apply only** — standard applications are skipped
- Login required (email + password in .env)
- May trigger security verification on first login
- Cookie persistence avoids repeated logins

### Naukri
- Login required
- Handles Naukri's chatbot-style application forms
- Supports resume upload during application

## Anti-Detection

The bot uses several anti-detection measures:
- `puppeteer-extra-plugin-stealth` (hides automation signals)
- Random user-agent rotation
- Randomized viewport sizes
- Human-like typing with variable delays
- Random delays between actions
- Cookie persistence to avoid repeated logins

## ☁️ Deploy Free to Render.com (24/7 Live)

1. **Push your code to GitHub**:
   ```bash
   git add .
   git commit -m "Ready for Render deployment"
   git push origin main
   ```

2. **Deploy on Render**:
   - Go to [dashboard.render.com](https://dashboard.render.com/)
   - Click **New +** → **Background Worker**
   - Connect your GitHub repository
   - Select **Docker** environment (Render will automatically detect `Dockerfile` & `render.yaml`)

3. **Add Environment Variables on Render**:
   - `BOT_TOKEN`
   - `ADMIN_CHAT_ID`
   - `LINKEDIN_EMAIL` & `LINKEDIN_PASSWORD`
   - `INDEED_EMAIL` & `INDEED_PASSWORD`
   - `NAUKRI_EMAIL` & `NAUKRI_PASSWORD`
   - `HEADLESS_MODE` = `true`

Click **Deploy**! Your bot will run 24/7 in the cloud on Render for free.

## ⚠️ Important Notes

1. **Use at your own risk** — platforms may flag automated activity
2. **Set HEADLESS_MODE=false** locally to watch the automation
3. **Adjust MAX_APPLICATIONS_PER_RUN** to avoid rate limiting
4. **Check screenshots** in `data/screenshots/` if something fails
5. **CAPTCHAs** may need manual solving (bot will wait)

## License

ISC
