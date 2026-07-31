/**
 * Menus — inline keyboard definitions for the Job Automation bot.
 */
const { Markup } = require('telegraf');

// ── Platform options ────────────────────────────────────
const PLATFORMS = {
  platform_indeed: '🔍 Indeed',
  platform_linkedin: '💼 LinkedIn',
  platform_naukri: '🇮🇳 Naukri',
  platform_all: '🌐 All Platforms',
};

// ── Job type options ────────────────────────────────────
const JOB_TYPES = {
  type_fulltime: '🕐 Full-time',
  type_parttime: '🕑 Part-time',
  type_contract: '📋 Contract',
  type_remote: '🏠 Remote',
  type_any: '🔄 Any Type',
};

/**
 * Main menu — shown on /start.
 */
function mainMenu() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('👤 Setup Profile', 'action_profile')],
    [Markup.button.callback('🔍 Configure Search', 'action_search')],
    [Markup.button.callback('🚀 Start Applying', 'action_apply')],
    [
      Markup.button.callback('📊 View Stats', 'action_stats'),
      Markup.button.callback('📜 Recent History', 'action_history'),
    ],
    [
      Markup.button.callback('⚡ Boost Naukri', 'action_boost'),
      Markup.button.callback('📥 Export CSV', 'action_export'),
    ],
    [Markup.button.callback('ℹ️ Help', 'action_help')],
  ]);
}

/**
 * Platform selection keyboard.
 */
function platformMenu() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🔍 Indeed', 'platform_indeed')],
    [Markup.button.callback('💼 LinkedIn', 'platform_linkedin')],
    [Markup.button.callback('🇮🇳 Naukri', 'platform_naukri')],
    [Markup.button.callback('🌐 All Platforms', 'platform_all')],
  ]);
}

/**
 * Job type selection keyboard.
 */
function jobTypeMenu() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('🕐 Full-time', 'type_fulltime'),
      Markup.button.callback('🕑 Part-time', 'type_parttime'),
    ],
    [
      Markup.button.callback('📋 Contract', 'type_contract'),
      Markup.button.callback('🏠 Remote', 'type_remote'),
    ],
    [Markup.button.callback('🔄 Any Type', 'type_any')],
  ]);
}

/**
 * Confirm / Cancel keyboard.
 */
function confirmMenu(confirmData = 'confirm_yes', cancelData = 'confirm_no') {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Confirm', confirmData),
      Markup.button.callback('❌ Cancel', cancelData),
    ],
  ]);
}

/**
 * Resolve a callback_data key to its human-readable name.
 * @param {string} key
 * @returns {string}
 */
function getPlatformName(key) {
  const label = PLATFORMS[key];
  if (!label) return key;
  return label.replace(/^[^\w]+/, '').trim();
}

/**
 * Resolve job type key to label.
 * @param {string} key
 * @returns {string}
 */
function getJobTypeName(key) {
  const label = JOB_TYPES[key];
  if (!label) return key;
  return label.replace(/^[^\w]+/, '').trim();
}

module.exports = {
  PLATFORMS,
  JOB_TYPES,
  mainMenu,
  platformMenu,
  jobTypeMenu,
  confirmMenu,
  getPlatformName,
  getJobTypeName,
};
