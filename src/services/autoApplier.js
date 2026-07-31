/**
 * Auto Applier Service — continuous background job application runner.
 *
 * Automatically searches and applies to jobs across Indeed, LinkedIn, and Naukri,
 * sending live one-by-one Telegram notifications for every single job applied.
 */
const { getSearchConfig } = require('../bot/scenes/searchScene');
const { getProfile } = require('./profileStore');
const { notifyApplication, notifyBatchSummary, sendNotification } = require('./notifier');
const { runIndeedAutomation } = require('../automation/indeed');
const { runLinkedInAutomation } = require('../automation/linkedin');
const { runNaukriAutomation } = require('../automation/naukri');
const config = require('../config');
const logger = require('../utils/logger');

let isAutoRunning = false;
let stopRequested = false;

function isRunning() {
  return isAutoRunning;
}

function stopAutoApplier() {
  stopRequested = true;
}

function resetAutoApplier() {
  isAutoRunning = false;
  stopRequested = false;
}

/**
 * Start the continuous job application runner.
 * @param {object} bot - Telegraf bot instance or ctx
 */
async function startAutoApplier(bot) {
  if (isAutoRunning) {
    logger.warn('Auto applier is already running');
    await sendNotification(bot, 'ℹ️ <b>Automation is already running!</b>\nSend /stop to cancel the current run.', 'HTML');
    return;
  }

  isAutoRunning = true;
  stopRequested = false;

  const profile = getProfile();
  const searchConfig = getSearchConfig();

  if (!profile || !searchConfig) {
    await sendNotification(bot, '⚠️ <b>Profile or Search Config missing!</b>\nUse /profile and /search first.', 'HTML');
    isAutoRunning = false;
    return;
  }

  const { keywords, location, platform } = searchConfig;
  const configured = config.getConfiguredPlatforms();

  await sendNotification(
    bot,
    `🚀 <b>AUTO JOB APPLIER STARTED!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `👤 <b>Applicant:</b> ${profile.fullName}\n` +
    `🔑 <b>Keywords:</b> ${keywords}\n` +
    `📍 <b>Location:</b> ${location}\n` +
    `🌐 <b>Platform:</b> ${platform}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `I will now apply to jobs and send updates <b>one by one</b> for every single job!`,
    'HTML'
  );

  try {
    // Platforms to run
    const targetPlatforms = [];
    const pLower = platform.toLowerCase();

    if (pLower.includes('all')) {
      if (configured.linkedin) targetPlatforms.push('linkedin');
      if (configured.indeed) targetPlatforms.push('indeed');
      if (configured.naukri) targetPlatforms.push('naukri');
    } else if (pLower.includes('linkedin')) {
      targetPlatforms.push('linkedin');
    } else if (pLower.includes('indeed')) {
      targetPlatforms.push('indeed');
    } else if (pLower.includes('naukri')) {
      targetPlatforms.push('naukri');
    }

    if (targetPlatforms.length === 0) {
      await sendNotification(bot, '⚠️ <b>No platforms configured in .env!</b>', 'HTML');
      return;
    }

    for (const p of targetPlatforms) {
      if (stopRequested) break;

      logger.info(`AutoApplier: Starting ${p.toUpperCase()} automation...`);

      const onProgress = async (app, index, total) => {
        if (stopRequested) throw new Error('Stopped by user');
        // Send live one-by-one Telegram message for every job!
        await notifyApplication(bot, app, index, total);
      };

      let results;
      if (p === 'linkedin') {
        results = await runLinkedInAutomation(keywords, location, onProgress);
      } else if (p === 'indeed') {
        results = await runIndeedAutomation(keywords, location, onProgress);
      } else if (p === 'naukri') {
        results = await runNaukriAutomation(keywords, location, onProgress);
      }

      if (results) {
        await notifyBatchSummary(bot, results);
      }
    }

    await sendNotification(
      bot,
      `🏁 <b>AUTO APPLIER CYCLE COMPLETE!</b>\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `Send /export to download your full application spreadsheet.`,
      'HTML'
    );
  } catch (err) {
    if (err.message === 'Stopped by user') {
      await sendNotification(bot, '🛑 <b>Auto applier stopped by user.</b>', 'HTML');
    } else {
      logger.error('Auto applier error:', err.message);
      await sendNotification(bot, `❌ <b>Auto applier error:</b> ${err.message}`, 'HTML');
    }
  } finally {
    isAutoRunning = false;
    stopRequested = false;
  }
}

module.exports = {
  startAutoApplier,
  stopAutoApplier,
  resetAutoApplier,
  isRunning,
};
