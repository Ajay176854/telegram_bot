/**
 * Job Application Automation Bot — Entry Point
 *
 * Initialises the Telegram bot, wires up sessions, scenes,
 * commands, and callback handlers, then launches with long polling.
 */
const { Telegraf, Scenes, session } = require('telegraf');
const config = require('./config');
const logger = require('./utils/logger');
const { registerCommands } = require('./bot/commands');
const { mainMenu, PLATFORMS, JOB_TYPES } = require('./bot/menus');
const profileScene = require('./bot/scenes/profileScene');
const searchScene = require('./bot/scenes/searchScene');
const applyScene = require('./bot/scenes/applyScene');

// ── Create the bot ──────────────────────────────────────
const bot = new Telegraf(config.BOT_TOKEN);

// ── Session middleware (in-memory) ──────────────────────
bot.use(session());

// ── Register all scenes via Stage ───────────────────────
const stage = new Scenes.Stage([profileScene, searchScene, applyScene]);
bot.use(stage.middleware());

// ── Register commands ───────────────────────────────────
registerCommands(bot);

// ── Handle inline keyboard button taps ──────────────────
// Main menu actions
bot.action('action_profile', async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.scene.enter('profile-wizard');
});

bot.action('action_search', async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.scene.enter('search-wizard');
});

bot.action('action_apply', async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.scene.enter('apply-wizard');
});

bot.action('action_stats', async (ctx) => {
  await ctx.answerCbQuery();
  // Trigger the /status command logic
  const { getStats } = require('./services/applicationStore');
  const { validateProfile } = require('./services/profileStore');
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
    `📅 *Today:* ${stats.today}\n\n` +
    `👤 *Profile:* ${valid ? '✅ Complete' : `⚠️ Missing: ${missing.join(', ')}`}\n` +
    `🌐 *Platforms:* ${configured.indeed ? '✅' : '❌'} Indeed | ${configured.linkedin ? '✅' : '❌'} LinkedIn | ${configured.naukri ? '✅' : '❌'} Naukri`,
    { parse_mode: 'Markdown' }
  );
});

bot.action('action_history', async (ctx) => {
  await ctx.answerCbQuery();
  const { getRecent } = require('./services/applicationStore');
  const recent = getRecent(10);

  if (recent.length === 0) {
    await ctx.reply('📜 No applications yet.\nSend /apply to start!');
    return;
  }

  const lines = recent.map((app) => {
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

bot.action('action_boost', async (ctx) => {
  await ctx.answerCbQuery('Boosting Naukri profile...');
  await ctx.reply('⚡ Refreshing Naukri profile headline to boost recruiter search ranking...');
  const { boostNaukriProfile } = require('./automation/naukri');
  const success = await boostNaukriProfile();
  if (success) {
    await ctx.reply('✅ Naukri profile headline updated successfully! Search ranking boosted 🚀');
  } else {
    await ctx.reply('⚠️ Could not update Naukri profile. Make sure NAUKRI_EMAIL and NAUKRI_PASSWORD are set in .env.');
  }
});

bot.action('action_export', async (ctx) => {
  await ctx.answerCbQuery();
  const { exportToCSV } = require('./services/applicationStore');
  try {
    const csvPath = exportToCSV();
    await ctx.replyWithDocument({ source: csvPath, filename: 'job_applications.csv' });
  } catch (err) {
    await ctx.reply(`❌ Failed to export CSV: ${err.message}`);
  }
});

bot.action('action_help', async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.reply(
    `🤖 *Job Automation Bot — Help*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `*Workflow:*\n` +
    `1️⃣ /profile → Set up your info\n` +
    `2️⃣ /search → Configure search\n` +
    `3️⃣ /apply → Start auto-applying!\n\n` +
    `*All Commands:*\n` +
    `/start /profile /search /apply\n` +
    `/status /history /stop /help`,
    { parse_mode: 'Markdown' }
  );
});

// ── Fallback: unknown text outside of scenes ────────────
bot.on('text', async (ctx) => {
  if (ctx.scene && ctx.scene.current) return;

  await ctx.reply(
    `I didn't quite get that 🤔\nSend /start to see the main menu!`
  );
});

// ── Error handler ───────────────────────────────────────
bot.catch((err, ctx) => {
  logger.error(`Bot error for ${ctx.updateType}:`, err.message);
});

// ── HTTP Health Check Server (for Render Web Service) ───
const http = require('http');
const PORT = process.env.PORT || 3000;
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('🤖 Job Automation Bot is online and healthy!');
}).listen(PORT, () => {
  logger.info(`HTTP health check server listening on port ${PORT}`);
});

// ── Launch ──────────────────────────────────────────────
async function startBot() {
  try {
    // Clear any active webhook to allow local long-polling
    await bot.telegram.deleteWebhook({ drop_pending_updates: true }).catch(() => {});
    await bot.launch();
    logger.success('🤖 Job Automation Bot is running!');
    logger.info(`Bot username: @${bot.botInfo?.username || '(loading...)'}`);

    const configured = config.getConfiguredPlatforms();
    logger.info(`Platforms configured: Indeed=${configured.indeed}, LinkedIn=${configured.linkedin}, Naukri=${configured.naukri}`);
  } catch (err) {
    logger.error('Failed to launch bot:', err.message);
    process.exit(1);
  }
}

startBot();

// ── Graceful shutdown ───────────────────────────────────
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
