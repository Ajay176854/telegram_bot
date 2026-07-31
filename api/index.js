/**
 * Vercel Serverless Webhook Endpoint for Telegram Bot
 */
const { Telegraf, Scenes, session } = require('telegraf');
const config = require('../src/config');
const logger = require('../src/utils/logger');
const { registerCommands } = require('../src/bot/commands');
const profileScene = require('../src/bot/scenes/profileScene');
const searchScene = require('../src/bot/scenes/searchScene');
const applyScene = require('../src/bot/scenes/applyScene');

const bot = new Telegraf(config.BOT_TOKEN);
bot.use(session());

const stage = new Scenes.Stage([profileScene, searchScene, applyScene]);
bot.use(stage.middleware());

registerCommands(bot);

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

module.exports = async (req, res) => {
  if (req.method === 'POST') {
    try {
      await bot.handleUpdate(req.body, res);
    } catch (err) {
      logger.error('Vercel Webhook error:', err.message);
      if (!res.headersSent) {
        res.status(200).send('OK');
      }
    }
  } else {
    res.status(200).send('🤖 Job Application Bot (Vercel Webhook Mode) is online!');
  }
};
