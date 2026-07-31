/**
 * Apply Scene — triggers the automation engine and sends
 * real-time progress updates via Telegram.
 *
 * Steps:
 * 0. Show search config + profile summary, ask confirmation
 * 1. Run automation in background, send updates
 * 2. Show summary when done
 */
const { Scenes, Markup } = require('telegraf');
const { getProfile, validateProfile } = require('../../services/profileStore');
const { getSearchConfig } = require('./searchScene');
const { getStats } = require('../../services/applicationStore');
const { notifyApplication, notifyBatchSummary } = require('../../services/notifier');
const { runIndeedAutomation } = require('../../automation/indeed');
const { runLinkedInAutomation } = require('../../automation/linkedin');
const { runNaukriAutomation } = require('../../automation/naukri');
const config = require('../../config');
const logger = require('../../utils/logger');

// Track running automation so we can stop it
let isRunning = false;
let shouldStop = false;

function getIsRunning() {
  return isRunning;
}

function requestStop() {
  shouldStop = true;
}

const applyScene = new Scenes.WizardScene(
  'apply-wizard',

  // ── Step 0: Show summary & confirm ────────────────
  async (ctx) => {
    // Validate profile
    const { valid, missing } = validateProfile();
    if (!valid) {
      await ctx.reply(
        `⚠️ *Profile incomplete!*\n\n` +
        `Missing: ${missing.join(', ')}\n\n` +
        `Please run /profile to complete your profile first.`,
        { parse_mode: 'Markdown' }
      );
      return ctx.scene.leave();
    }

    // Check search config
    const searchConfig = getSearchConfig();
    if (!searchConfig || !searchConfig.keywords) {
      await ctx.reply(
        `⚠️ *No search configured!*\n\n` +
        `Please run /search to set up your job search first.`,
        { parse_mode: 'Markdown' }
      );
      return ctx.scene.leave();
    }

    // Check if already running
    if (isRunning) {
      await ctx.reply(
        `⚠️ *Automation is already running!*\n\n` +
        `Send /stop to cancel the current run.`,
        { parse_mode: 'Markdown' }
      );
      return ctx.scene.leave();
    }

    const profile = getProfile();
    const platforms = config.getConfiguredPlatforms();

    // Check if selected platform has credentials
    const selectedPlatform = searchConfig.platform.toLowerCase();
    if (selectedPlatform !== 'all platforms') {
      const platformKey = selectedPlatform;
      if (platforms[platformKey] === false) {
        await ctx.reply(
          `⚠️ *No credentials for ${searchConfig.platform}!*\n\n` +
          `Add your ${searchConfig.platform} email & password to the .env file.`,
          { parse_mode: 'Markdown' }
        );
        return ctx.scene.leave();
      }
    }

    await ctx.reply(
      `🚀 *Ready to Apply!*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 *Profile:* ${profile.fullName}\n` +
      `🔑 *Keywords:* ${searchConfig.keywords}\n` +
      `📍 *Location:* ${searchConfig.location}\n` +
      `🌐 *Platform:* ${searchConfig.platform}\n` +
      `💼 *Job Type:* ${searchConfig.jobType}\n` +
      `🔢 *Max per platform:* ${config.MAX_APPLICATIONS_PER_RUN}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `⚡ Confirm to start the automation:`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback('✅ Start Applying!', 'apply_confirm'),
            Markup.button.callback('❌ Cancel', 'apply_cancel'),
          ],
        ]),
      }
    );

    return ctx.wizard.next();
  },

  // ── Step 1: Wait for confirmation ─────────────────
  async (ctx) => {
    if (ctx.message?.text) {
      await ctx.reply('⚠️ Please use the buttons above to confirm or cancel.');
    }
    return; // Stay here, buttons handle the flow
  }
);

// ── Confirm button handler ──────────────────────────────
applyScene.action('apply_confirm', async (ctx) => {
  await ctx.answerCbQuery('Starting automation...');
  await ctx.reply('🤖 <b>Automation Started!</b>\nI will send live updates for every job application...', { parse_mode: 'HTML' });
  await ctx.scene.leave();

  const { startAutoApplier, resetAutoApplier } = require('../../services/autoApplier');
  resetAutoApplier();
  startAutoApplier(ctx).catch((err) => {
    logger.error('Automation error:', err.message);
  });
});

// ── Cancel button handler ───────────────────────────────
applyScene.action('apply_cancel', async (ctx) => {
  await ctx.answerCbQuery('Cancelled');
  await ctx.reply('❌ Automation cancelled.\nSend /apply to try again.');
  return ctx.scene.leave();
});

// ── Scene commands ──────────────────────────────────────
applyScene.command('cancel', async (ctx) => {
  await ctx.reply('❌ Automation cancelled.');
  return ctx.scene.leave();
});

/**
 * Run the automation based on search config.
 * This runs in the background after scene exits.
 */
async function runAutomation(ctx) {
  const searchConfig = getSearchConfig();
  if (!searchConfig) return;

  isRunning = true;
  shouldStop = false;

  const { keywords, location, platform } = searchConfig;
  const platformLower = platform.toLowerCase();

  // Progress callback — notify user for each application
  const onProgress = async (app, index, total) => {
    if (shouldStop) throw new Error('Stopped by user');
    try {
      await notifyApplication(ctx, app, index, total);
    } catch (e) {
      // Don't let notification errors stop automation
    }
  };

  try {
    // Determine which platforms to run
    const platformsToRun = [];
    if (platformLower === 'all platforms' || platformLower === 'all') {
      const configured = config.getConfiguredPlatforms();
      if (configured.indeed) platformsToRun.push('indeed');
      if (configured.linkedin) platformsToRun.push('linkedin');
      if (configured.naukri) platformsToRun.push('naukri');
    } else if (platformLower.includes('indeed')) {
      platformsToRun.push('indeed');
    } else if (platformLower.includes('linkedin')) {
      platformsToRun.push('linkedin');
    } else if (platformLower.includes('naukri')) {
      platformsToRun.push('naukri');
    }

    if (platformsToRun.length === 0) {
      await ctx.reply(
        `⚠️ No platforms configured with credentials!\n` +
        `Add platform credentials to your .env file.`
      );
      return;
    }

    // Run each platform sequentially
    for (const p of platformsToRun) {
      if (shouldStop) {
        await ctx.reply('🛑 Automation stopped by user.');
        break;
      }

      await ctx.reply(`🔄 Starting ${p.toUpperCase()} automation...`);

      let results;
      switch (p) {
        case 'indeed':
          results = await runIndeedAutomation(keywords, location, onProgress);
          break;
        case 'linkedin':
          results = await runLinkedInAutomation(keywords, location, onProgress);
          break;
        case 'naukri':
          results = await runNaukriAutomation(keywords, location, onProgress);
          break;
      }

      if (results) {
        await notifyBatchSummary(ctx, results);
      }
    }

    // Final summary
    const stats = getStats();
    await ctx.reply(
      `🏁 *All Done!*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📊 Total applications today: ${stats.today}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Send /status for full statistics.`,
      { parse_mode: 'Markdown' }
    );
  } catch (err) {
    if (err.message === 'Stopped by user') {
      await ctx.reply('🛑 Automation stopped.');
    } else {
      logger.error('Automation run error:', err.message);
      await ctx.reply(`❌ Automation error: ${err.message}`);
    }
  } finally {
    isRunning = false;
    shouldStop = false;
  }
}

module.exports = applyScene;
module.exports.getIsRunning = getIsRunning;
module.exports.requestStop = requestStop;
