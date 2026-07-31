/**
 * Notifier — sends job application status updates to the user via Telegram.
 */
const config = require('../config');
const logger = require('../utils/logger');

/**
 * Escape HTML special characters to prevent Telegram API formatting errors.
 * @param {string} str
 * @returns {string}
 */
function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Send a message to the Telegram chat (prioritizes active chat, falls back to ADMIN_CHAT_ID).
 * @param {object} bot - Telegraf bot instance or Context (ctx)
 * @param {string} message - Message text
 * @param {string} [parseMode='HTML'] - Formatting mode ('HTML' | 'Markdown' | null)
 */
async function sendNotification(bot, message, parseMode = 'HTML') {
  // Target the chat where the user clicked, or fallback to ADMIN_CHAT_ID
  const chatId = bot.chat?.id || bot.from?.id || config.ADMIN_CHAT_ID;
  if (!chatId) {
    logger.info('No chat ID available for notification:');
    logger.info('\n' + message);
    return;
  }

  const telegram = bot.telegram || bot;

  // Rate-limit protection delay
  await new Promise((r) => setTimeout(r, 1000));

  try {
    if (parseMode) {
      await telegram.sendMessage(chatId, message, { parse_mode: parseMode });
    } else {
      await telegram.sendMessage(chatId, message);
    }
  } catch (err) {
    logger.warn(`Notification send error (${parseMode}):`, err.message);
    try {
      // Fallback: strip HTML tags and send plain text
      const plainText = message.replace(/<[^>]+>/g, '');
      await telegram.sendMessage(chatId, plainText);
    } catch (fallbackErr) {
      logger.error('Failed to send plain text fallback notification:', fallbackErr.message);
    }
  }
}

/**
 * Notify about a single application result with counter progress.
 * @param {object} bot
 * @param {object} app - Application record
 * @param {number} [index] - Current application number (1-based)
 * @param {number} [total] - Total applications limit
 */
async function notifyApplication(bot, app, index, total) {
  const statusEmoji = {
    applied: '✅',
    skipped: '⏭️',
    failed: '❌',
  };

  const emoji = statusEmoji[app.status] || '📋';
  const counterStr = index && total ? `[${index}/${total}] ` : '';

  const message =
    `<b>${counterStr}${emoji} ${escapeHTML(app.jobTitle)}</b>\n` +
    `🏢 <b>Company:</b> ${escapeHTML(app.company)}\n` +
    `🌐 <b>Platform:</b> ${escapeHTML(app.platform)}\n` +
    `📍 <b>Location:</b> ${escapeHTML(app.location || 'N/A')}\n` +
    `📌 <b>Status:</b> ${escapeHTML(app.status.toUpperCase())}\n` +
    (app.errorReason ? `⚠️ <b>Reason:</b> ${escapeHTML(app.errorReason)}\n` : '');

  await sendNotification(bot, message, 'HTML');
}

/**
 * Send a batch summary after an automation run completes.
 * @param {object} bot
 * @param {object} results
 */
async function notifyBatchSummary(bot, results) {
  const message =
    `📊 <b>Automation Run Complete!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🌐 <b>Platform:</b> ${escapeHTML(results.platform)}\n` +
    `✅ <b>Applied:</b> ${results.applied}\n` +
    `⏭️ <b>Skipped:</b> ${results.skipped}\n` +
    `❌ <b>Failed:</b> ${results.failed}\n` +
    `⏱️ <b>Duration:</b> ${Math.round(results.duration)}s\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Send /status for full stats.`;

  await sendNotification(bot, message, 'HTML');
}

/**
 * Send a stats summary.
 * @param {object} bot
 * @param {object} stats - From applicationStore.getStats()
 */
async function notifyStats(bot, stats) {
  const message =
    `📈 <b>Application Statistics</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📋 <b>Total:</b> ${stats.total}\n` +
    `✅ <b>Applied:</b> ${stats.applied}\n` +
    `⏭️ <b>Skipped:</b> ${stats.skipped}\n` +
    `❌ <b>Failed:</b> ${stats.failed}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🔹 Indeed: ${stats.byPlatform.indeed}\n` +
    `🔹 LinkedIn: ${stats.byPlatform.linkedin}\n` +
    `🔹 Naukri: ${stats.byPlatform.naukri}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📅 <b>Today:</b> ${stats.today} applications`;

  await sendNotification(bot, message, 'HTML');
}

module.exports = {
  sendNotification,
  notifyApplication,
  notifyBatchSummary,
  notifyStats,
  escapeHTML,
};
