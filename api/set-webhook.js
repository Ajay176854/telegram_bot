/**
 * Endpoint to automatically set the Telegram Webhook for Vercel deployment.
 * Visit https://<your-vercel-app>.vercel.app/api/set-webhook to trigger.
 */
const { Telegraf } = require('telegraf');
const config = require('../src/config');

module.exports = async (req, res) => {
  try {
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const protocol = req.headers['x-forwarded-proto'] || 'https';
    const webhookUrl = `${protocol}://${host}/api/index`;

    const bot = new Telegraf(config.BOT_TOKEN);
    await bot.telegram.setWebhook(webhookUrl);

    res.status(200).json({
      success: true,
      message: `Telegram webhook set to ${webhookUrl}`,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
};
