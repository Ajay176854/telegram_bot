/**
 * Search Scene — wizard to configure job search parameters.
 *
 * Steps:
 * 0. Select platform(s) via inline buttons
 * 1. Enter job keywords
 * 2. Enter location
 * 3. Select job type via inline buttons
 * 4. Confirm & save search config
 */
const { Scenes } = require('telegraf');
const fs = require('fs');
const path = require('path');
const { platformMenu, jobTypeMenu, getPlatformName, getJobTypeName } = require('../menus');
const config = require('../../config');
const logger = require('../../utils/logger');

const SEARCH_CONFIG_FILE = path.join(config.DATA_DIR, 'search_config.json');

/**
 * Save search config to file.
 */
function saveSearchConfig(searchConfig) {
  if (!fs.existsSync(config.DATA_DIR)) {
    fs.mkdirSync(config.DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(SEARCH_CONFIG_FILE, JSON.stringify(searchConfig, null, 2), 'utf-8');
  logger.success('Search config saved');
  return searchConfig;
}

/**
 * Get saved search config.
 */
function getSearchConfig() {
  if (fs.existsSync(SEARCH_CONFIG_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(SEARCH_CONFIG_FILE, 'utf-8'));
    } catch {
      return null;
    }
  }
  return null;
}

const searchScene = new Scenes.WizardScene(
  'search-wizard',

  // ── Step 0: Select platform ───────────────────────
  async (ctx) => {
    const existing = getSearchConfig();
    if (existing) {
      await ctx.reply(
        `🔍 *Current Search Config:*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `🌐 *Platform:* ${existing.platform}\n` +
        `🔑 *Keywords:* ${existing.keywords}\n` +
        `📍 *Location:* ${existing.location}\n` +
        `💼 *Job Type:* ${existing.jobType}\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Let's update your search. Select a platform:`,
        { parse_mode: 'Markdown', ...platformMenu() }
      );
    } else {
      await ctx.reply(
        `🔍 *Job Search Configuration*\n\n` +
        `Let's set up what kind of jobs to search for.\n\n` +
        `*Step 1:* Select the platform(s) to search on:`,
        { parse_mode: 'Markdown', ...platformMenu() }
      );
    }

    ctx.scene.state.searchData = existing || {};
    return ctx.wizard.next();
  },

  // ── Step 1: Wait for platform selection, ask keywords ──
  async (ctx) => {
    // This step handles text input for keywords
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type your job search keywords.');
      return;
    }

    const keywords = ctx.message.text.trim();
    if (keywords.startsWith('/')) {
      await ctx.reply('↩️ Use /cancel to exit. Please type your search keywords:');
      return;
    }

    ctx.scene.state.searchData.keywords = keywords;

    const currentLocation = ctx.scene.state.searchData.location || '';
    await ctx.reply(
      `📍 *Step 3:* Enter the *job location*:\n` +
      `_Example: Bangalore, Mumbai, New Delhi, Remote_` +
      (currentLocation ? `\n_(Current: ${currentLocation})_` : ''),
      { parse_mode: 'Markdown' }
    );

    return ctx.wizard.next();
  },

  // ── Step 2: Capture location, ask job type ────────
  async (ctx) => {
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type the job location.');
      return;
    }

    const location = ctx.message.text.trim();
    if (location.startsWith('/')) {
      await ctx.reply('↩️ Use /cancel to exit. Please type the location:');
      return;
    }

    ctx.scene.state.searchData.location = location;

    await ctx.reply(
      `💼 *Step 4:* Select the *job type*:`,
      { parse_mode: 'Markdown', ...jobTypeMenu() }
    );

    return ctx.wizard.next();
  },

  // ── Step 3: Wait for job type, show summary ───────
  async (ctx) => {
    // This step just waits — job type is set via callback
    // If user sends text, prompt them to use the buttons
    if (ctx.message?.text) {
      await ctx.reply('⚠️ Please use the buttons above to select a job type.', jobTypeMenu());
    }
    return; // Stay on this step
  }
);

// ── Handle platform selection callbacks ─────────────────
searchScene.action(/^platform_/, async (ctx) => {
  const platformKey = ctx.callbackQuery.data;
  const platformName = getPlatformName(platformKey);
  ctx.scene.state.searchData.platform = platformName;

  await ctx.answerCbQuery(`Selected: ${platformName}`);

  const currentKeywords = ctx.scene.state.searchData.keywords || '';
  await ctx.reply(
    `✅ Platform: *${platformName}*\n\n` +
    `🔑 *Step 2:* Enter your *job search keywords*:\n` +
    `_Example: Node.js developer, Python engineer, Full stack_` +
    (currentKeywords ? `\n_(Current: ${currentKeywords})_` : ''),
    { parse_mode: 'Markdown' }
  );
});

// ── Handle job type selection callbacks ─────────────────
searchScene.action(/^type_/, async (ctx) => {
  const typeKey = ctx.callbackQuery.data;
  const typeName = getJobTypeName(typeKey);
  ctx.scene.state.searchData.jobType = typeName;

  await ctx.answerCbQuery(`Selected: ${typeName}`);

  // Save the search config
  const searchConfig = saveSearchConfig({
    ...ctx.scene.state.searchData,
    updatedAt: new Date().toISOString(),
  });

  await ctx.reply(
    `✅ *Search Configuration Saved!*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🌐 *Platform:* ${searchConfig.platform}\n` +
    `🔑 *Keywords:* ${searchConfig.keywords}\n` +
    `📍 *Location:* ${searchConfig.location}\n` +
    `💼 *Job Type:* ${searchConfig.jobType}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Send /apply to start the automation! 🚀`,
    { parse_mode: 'Markdown' }
  );

  return ctx.scene.leave();
});

// ── Scene commands ──────────────────────────────────────
searchScene.command('cancel', async (ctx) => {
  await ctx.reply('❌ Search config cancelled.\nSend /search to try again.');
  return ctx.scene.leave();
});

module.exports = searchScene;
module.exports.getSearchConfig = getSearchConfig;
module.exports.saveSearchConfig = saveSearchConfig;
