/**
 * Commands — registers all bot commands for Job Application Automation.
 *
 * Commands:
 * /start   — Welcome + dashboard
 * /profile — Setup profile wizard
 * /search  — Configure job search
 * /apply   — Start automation
 * /status  — View statistics
 * /history — Recent applications
 * /stop    — Stop running automation
 * /help    — Command reference
 */
const { mainMenu } = require('./menus');
const { getProfile, validateProfile } = require('../services/profileStore');
const { getStats, getRecent } = require('../services/applicationStore');
const config = require('../config');
const logger = require('../utils/logger');

const WELCOME_TEXT =
  `🚀 *Job Application Automation Bot*\n` +
  `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
  `Automate your job applications on:\n` +
  `🔍 *Indeed* | 💼 *LinkedIn* | 🇮🇳 *Naukri*\n\n` +
  `Set up your profile, configure your search,\n` +
  `and let the bot apply for you! 🤖\n\n` +
  `━━━━━━━━━━━━━━━━━━━━━━\n` +
  `Choose an action below:`;

/**
 * Register all command handlers on the bot.
 * @param {import('telegraf').Telegraf} bot
 */
function registerCommands(bot) {
  // ── /start ─────────────────────────────────────────
  bot.start(async (ctx) => {
    logger.info(`/start from ${ctx.from.first_name} (${ctx.from.id})`);

    // Show quick status dashboard
    const profile = getProfile();
    const stats = getStats();
    const configured = config.getConfiguredPlatforms();

    const statusLines = [];
    statusLines.push(profile ? `👤 Profile: ✅ ${profile.fullName}` : `👤 Profile: ❌ Not set up`);
    statusLines.push(`🌐 Platforms: ${configured.indeed ? '✅' : '❌'} Indeed | ${configured.linkedin ? '✅' : '❌'} LinkedIn | ${configured.naukri ? '✅' : '❌'} Naukri`);
    statusLines.push(`📊 Total Applied: ${stats.applied} | Today: ${stats.today}`);

    await ctx.reply(
      WELCOME_TEXT + `\n\n` + statusLines.join('\n'),
      { parse_mode: 'Markdown', ...mainMenu() }
    );
  });

  // ── /profile ──────────────────────────────────────
  bot.command('profile', async (ctx) => {
    logger.info(`/profile from ${ctx.from.first_name}`);
    await ctx.scene.enter('profile-wizard');
  });

  // ── /search ───────────────────────────────────────
  bot.command('search', async (ctx) => {
    logger.info(`/search from ${ctx.from.first_name}`);
    await ctx.scene.enter('search-wizard');
  });

  // ── /apply ────────────────────────────────────────
  bot.command('apply', async (ctx) => {
    logger.info(`/apply from ${ctx.from.first_name}`);
    await ctx.scene.enter('apply-wizard');
  });

  // ── /stop ─────────────────────────────────────────
  bot.command('stop', async (ctx) => {
    const { stopAutoApplier, isRunning } = require('../services/autoApplier');
    const applyScene = require('./scenes/applyScene');

    if (isRunning() || applyScene.getIsRunning()) {
      stopAutoApplier();
      applyScene.requestStop();
      await ctx.reply('🛑 Stopping automation... Please wait for the current application to finish.');
    } else {
      await ctx.reply('ℹ️ No automation is currently running.');
    }
  });

  // ── /status ───────────────────────────────────────
  bot.command('status', async (ctx) => {
    const stats = getStats();
    const { valid, missing } = validateProfile();
    const configured = config.getConfiguredPlatforms();

    await ctx.reply(
      `📈 *Application Statistics*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📋 *Total:* ${stats.total}\n` +
      `✅ *Applied:* ${stats.applied}\n` +
      `⏭️ *Skipped:* ${stats.skipped}\n` +
      `❌ *Failed:* ${stats.failed}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `🔍 Indeed: ${stats.byPlatform.indeed}\n` +
      `💼 LinkedIn: ${stats.byPlatform.linkedin}\n` +
      `🇮🇳 Naukri: ${stats.byPlatform.naukri}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📅 *Today:* ${stats.today} applications\n\n` +
      `👤 *Profile:* ${valid ? '✅ Complete' : `⚠️ Missing: ${missing.join(', ')}`}\n` +
      `🌐 *Platforms:* ${configured.indeed ? '✅' : '❌'} Indeed | ${configured.linkedin ? '✅' : '❌'} LinkedIn | ${configured.naukri ? '✅' : '❌'} Naukri`,
      { parse_mode: 'Markdown' }
    );
  });

  // ── /history ──────────────────────────────────────
  bot.command('history', async (ctx) => {
    const recent = getRecent(10);

    if (recent.length === 0) {
      await ctx.reply('📜 No applications yet.\nSend /apply to start!');
      return;
    }

    const lines = recent.map((app, i) => {
      const emoji = app.status === 'applied' ? '✅' : app.status === 'skipped' ? '⏭️' : '❌';
      const time = new Date(app.timestamp).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'short',
        timeStyle: 'short',
      });
      return `${emoji} *${app.jobTitle}*\n   🏢 ${app.company} | 🌐 ${app.platform} | 🕐 ${time}`;
    });

    await ctx.reply(
      `📜 *Recent Applications (Last 10)*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      lines.join('\n\n'),
      { parse_mode: 'Markdown' }
    );
  });

  // ── /export ───────────────────────────────────────
  bot.command('export', async (ctx) => {
    logger.info(`/export from ${ctx.from.first_name}`);
    const { exportToCSV } = require('../services/applicationStore');
    try {
      const csvPath = exportToCSV();
      await ctx.replyWithDocument({ source: csvPath, filename: 'job_applications.csv' });
    } catch (err) {
      await ctx.reply(`❌ Failed to export CSV: ${err.message}`);
    }
  });

  // ── /boost ────────────────────────────────────────
  bot.command('boost', async (ctx) => {
    logger.info(`/boost from ${ctx.from.first_name}`);
    await ctx.reply('⚡ Refreshing Naukri profile headline to boost recruiter search ranking...');
    const { boostNaukriProfile } = require('../automation/naukri');
    const success = await boostNaukriProfile();
    if (success) {
      await ctx.reply('✅ Naukri profile headline updated successfully! Search ranking boosted 🚀');
    } else {
      await ctx.reply('⚠️ Could not update Naukri profile. Make sure NAUKRI_EMAIL and NAUKRI_PASSWORD are set in .env.');
    }
  });

  // ── /help ─────────────────────────────────────────
  bot.help(async (ctx) => {
    await ctx.reply(
      `🤖 *Job Automation Bot — Help*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `*Commands:*\n` +
      `/start — Dashboard & quick actions\n` +
      `/profile — Setup your job profile\n` +
      `/search — Configure job search\n` +
      `/apply — Start applying to jobs\n` +
      `/boost — Refresh Naukri profile score\n` +
      `/export — Download CSV of applications\n` +
      `/status — View application stats\n` +
      `/history — Recent applications\n` +
      `/stop — Stop running automation\n` +
      `/help — This help message\n\n` +
      `*Workflow:*\n` +
      `1️⃣ /profile → Set up your info\n` +
      `2️⃣ /search → Configure search params\n` +
      `3️⃣ /apply → Start auto-applying!\n\n` +
      `*Tips:*\n` +
      `• Add platform credentials in .env\n` +
      `• Set HEADLESS\\_MODE=false to watch\n` +
      `• Resume uploads work via Telegram`,
      { parse_mode: 'Markdown' }
    );
  });

  // ── Greeting triggers ─────────────────────────────
  bot.hears(/^(hi|hello|hey|hola|sup|start)$/i, async (ctx) => {
    if (ctx.scene && ctx.scene.current) return;
    logger.info(`Greeting from ${ctx.from.first_name} (${ctx.from.id})`);
    await ctx.reply(WELCOME_TEXT, { parse_mode: 'Markdown', ...mainMenu() });
  });
}

module.exports = { registerCommands };
