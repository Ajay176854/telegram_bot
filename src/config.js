/**
 * Configuration — loads and validates environment variables
 * for Job Application Automation.
 */
require('dotenv').config();
const path = require('path');

const config = {
  // ── Telegram ──────────────────────────────────────
  BOT_TOKEN: process.env.BOT_TOKEN,
  ADMIN_CHAT_ID: process.env.ADMIN_CHAT_ID || null,

  // ── LinkedIn ──────────────────────────────────────
  LINKEDIN_EMAIL: process.env.LINKEDIN_EMAIL || '',
  LINKEDIN_PASSWORD: process.env.LINKEDIN_PASSWORD || '',

  // ── Indeed ────────────────────────────────────────
  INDEED_EMAIL: process.env.INDEED_EMAIL || '',
  INDEED_PASSWORD: process.env.INDEED_PASSWORD || '',

  // ── Naukri ────────────────────────────────────────
  NAUKRI_EMAIL: process.env.NAUKRI_EMAIL || '',
  NAUKRI_PASSWORD: process.env.NAUKRI_PASSWORD || '',

  // ── Automation ────────────────────────────────────
  MAX_APPLICATIONS_PER_RUN: parseInt(process.env.MAX_APPLICATIONS_PER_RUN, 10) || 25,
  HEADLESS_MODE: process.env.HEADLESS_MODE !== 'false',
  APPLICATION_DELAY_MS: parseInt(process.env.APPLICATION_DELAY_MS, 10) || 3000,

  // ── Paths ─────────────────────────────────────────
  DATA_DIR: path.resolve(__dirname, '..', 'data'),
  RESUME_DIR: path.resolve(__dirname, '..', 'data', 'resumes'),
  SCREENSHOTS_DIR: path.resolve(__dirname, '..', 'data', 'screenshots'),
  COOKIES_DIR: path.resolve(__dirname, '..', 'data', 'cookies'),
};

// ── Validation ──────────────────────────────────────
if (!config.BOT_TOKEN || config.BOT_TOKEN === 'your_telegram_bot_token_here') {
  console.error(
    '\n❌  BOT_TOKEN is missing!\n' +
    '   1. Create a bot via @BotFather on Telegram\n' +
    '   2. Paste the token into your .env file\n'
  );
  process.exit(1);
}

/**
 * Check which platforms have credentials configured.
 * @returns {object} { linkedin: bool, indeed: bool, naukri: bool }
 */
config.getConfiguredPlatforms = function () {
  return {
    linkedin: !!(this.LINKEDIN_EMAIL && this.LINKEDIN_PASSWORD),
    indeed: !!(this.INDEED_EMAIL && this.INDEED_PASSWORD),
    naukri: !!(this.NAUKRI_EMAIL && this.NAUKRI_PASSWORD),
  };
};

module.exports = config;
