/**
 * Profile Scene — multi-step wizard to collect user's job profile.
 *
 * Steps:
 * 0. Full name
 * 1. Email
 * 2. Phone
 * 3. Skills (comma-separated)
 * 4. Years of experience
 * 5. Preferred job titles (comma-separated)
 * 6. Preferred locations (comma-separated)
 * 7. Resume upload (PDF)
 * 8. Cover letter (optional)
 * 9. Confirm & save
 */
const { Scenes } = require('telegraf');
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { saveProfile, getProfile } = require('../../services/profileStore');
const config = require('../../config');
const logger = require('../../utils/logger');

const profileScene = new Scenes.WizardScene(
  'profile-wizard',

  // ── Step 0: Full Name ─────────────────────────────
  async (ctx) => {
    const existing = getProfile();
    if (existing) {
      await ctx.reply(
        `📝 *Current Profile:*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `👤 *Name:* ${existing.fullName}\n` +
        `📧 *Email:* ${existing.email}\n` +
        `📱 *Phone:* ${existing.phone}\n` +
        `🛠️ *Skills:* ${existing.skills?.join(', ') || 'Not set'}\n` +
        `📅 *Experience:* ${existing.experience || 0} years\n` +
        `💼 *Job Titles:* ${existing.jobTitles?.join(', ') || 'Not set'}\n` +
        `📍 *Locations:* ${existing.locations?.join(', ') || 'Not set'}\n` +
        `📄 *Resume:* ${existing.resumePath ? '✅ Uploaded' : '❌ Not uploaded'}\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Let's update your profile. You can send /skip to keep current values.\n\n` +
        `Please enter your *full name*:`,
        { parse_mode: 'Markdown' }
      );
    } else {
      await ctx.reply(
        `👤 *Profile Setup*\n\n` +
        `Let's set up your job profile for automation.\n` +
        `This info will be used to fill out application forms.\n\n` +
        `Please enter your *full name*:`,
        { parse_mode: 'Markdown' }
      );
    }
    ctx.scene.state.profileData = existing || {};
    return ctx.wizard.next();
  },

  // ── Step 1: Capture name, ask email ───────────────
  async (ctx) => {
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type your full name as text.');
      return;
    }
    const text = ctx.message.text.trim();
    if (text !== '/skip') {
      ctx.scene.state.profileData.fullName = text;
    }

    const current = ctx.scene.state.profileData.email || '';
    await ctx.reply(
      `📧 Enter your *email address*:` + (current ? `\n_(Current: ${current}. Send /skip to keep)_` : ''),
      { parse_mode: 'Markdown' }
    );
    return ctx.wizard.next();
  },

  // ── Step 2: Capture email, ask phone ──────────────
  async (ctx) => {
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type your email as text.');
      return;
    }
    const text = ctx.message.text.trim();
    if (text !== '/skip') {
      ctx.scene.state.profileData.email = text;
    }

    const current = ctx.scene.state.profileData.phone || '';
    await ctx.reply(
      `📱 Enter your *phone number*:` + (current ? `\n_(Current: ${current}. Send /skip to keep)_` : ''),
      { parse_mode: 'Markdown' }
    );
    return ctx.wizard.next();
  },

  // ── Step 3: Capture phone, ask skills ─────────────
  async (ctx) => {
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type your phone number as text.');
      return;
    }
    const text = ctx.message.text.trim();
    if (text !== '/skip') {
      ctx.scene.state.profileData.phone = text;
    }

    const current = ctx.scene.state.profileData.skills?.join(', ') || '';
    await ctx.reply(
      `🛠️ Enter your *skills* (comma-separated):\n` +
      `_Example: JavaScript, Python, React, Node.js_` +
      (current ? `\n_(Current: ${current}. Send /skip to keep)_` : ''),
      { parse_mode: 'Markdown' }
    );
    return ctx.wizard.next();
  },

  // ── Step 4: Capture skills, ask experience ────────
  async (ctx) => {
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type your skills as text.');
      return;
    }
    const text = ctx.message.text.trim();
    if (text !== '/skip') {
      ctx.scene.state.profileData.skills = text.split(',').map((s) => s.trim()).filter(Boolean);
    }

    const current = ctx.scene.state.profileData.experience;
    await ctx.reply(
      `📅 Enter your *years of experience* (number):` +
      (current !== undefined ? `\n_(Current: ${current}. Send /skip to keep)_` : ''),
      { parse_mode: 'Markdown' }
    );
    return ctx.wizard.next();
  },

  // ── Step 5: Capture experience, ask job titles ────
  async (ctx) => {
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type your experience as a number.');
      return;
    }
    const text = ctx.message.text.trim();
    if (text !== '/skip') {
      ctx.scene.state.profileData.experience = parseInt(text, 10) || 0;
    }

    const current = ctx.scene.state.profileData.jobTitles?.join(', ') || '';
    await ctx.reply(
      `💼 Enter your *preferred job titles* (comma-separated):\n` +
      `_Example: Software Engineer, Full Stack Developer, Node.js Developer_` +
      (current ? `\n_(Current: ${current}. Send /skip to keep)_` : ''),
      { parse_mode: 'Markdown' }
    );
    return ctx.wizard.next();
  },

  // ── Step 6: Capture titles, ask locations ─────────
  async (ctx) => {
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type your preferred job titles as text.');
      return;
    }
    const text = ctx.message.text.trim();
    if (text !== '/skip') {
      ctx.scene.state.profileData.jobTitles = text.split(',').map((s) => s.trim()).filter(Boolean);
    }

    const current = ctx.scene.state.profileData.locations?.join(', ') || '';
    await ctx.reply(
      `📍 Enter your *preferred locations* (comma-separated):\n` +
      `_Example: Bangalore, Mumbai, Remote_` +
      (current ? `\n_(Current: ${current}. Send /skip to keep)_` : ''),
      { parse_mode: 'Markdown' }
    );
    return ctx.wizard.next();
  },

  // ── Step 7: Capture locations, ask resume ─────────
  async (ctx) => {
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type your preferred locations as text.');
      return;
    }
    const text = ctx.message.text.trim();
    if (text !== '/skip') {
      ctx.scene.state.profileData.locations = text.split(',').map((s) => s.trim()).filter(Boolean);
    }

    const hasResume = !!ctx.scene.state.profileData.resumePath;
    await ctx.reply(
      `📄 *Upload your resume* (PDF file):\n\n` +
      `Send a PDF file, or send /skip to ${hasResume ? 'keep your current resume' : 'skip for now'}.`,
      { parse_mode: 'Markdown' }
    );
    return ctx.wizard.next();
  },

  // ── Step 8: Capture resume, ask cover letter ──────
  async (ctx) => {
    if (ctx.message?.document) {
      // Handle file upload
      const doc = ctx.message.document;
      if (!doc.file_name.endsWith('.pdf')) {
        await ctx.reply('⚠️ Please upload a *PDF* file only.', { parse_mode: 'Markdown' });
        return;
      }

      try {
        // Ensure resume directory exists
        if (!fs.existsSync(config.RESUME_DIR)) {
          fs.mkdirSync(config.RESUME_DIR, { recursive: true });
        }

        // Download the file
        const fileLink = await ctx.telegram.getFileLink(doc.file_id);
        const filePath = path.join(config.RESUME_DIR, `resume_${Date.now()}.pdf`);

        await downloadFile(fileLink.href, filePath);
        ctx.scene.state.profileData.resumePath = filePath;

        await ctx.reply('✅ Resume uploaded successfully!');
      } catch (err) {
        logger.error('Resume download error:', err.message);
        await ctx.reply('⚠️ Failed to download resume. You can place it manually in the data/resumes/ folder.');
      }
    } else if (ctx.message?.text?.trim() !== '/skip') {
      await ctx.reply('⚠️ Please send a PDF file or /skip.');
      return;
    }

    await ctx.reply(
      `📝 *Cover letter template* (optional):\n\n` +
      `Type your cover letter text, or send /skip to skip.\n` +
      `_You can use {company} and {title} as placeholders._`,
      { parse_mode: 'Markdown' }
    );
    return ctx.wizard.next();
  },

  // ── Step 9: Capture cover letter, save profile ────
  async (ctx) => {
    if (!ctx.message?.text) {
      await ctx.reply('⚠️ Please type your cover letter or send /skip.');
      return;
    }
    const text = ctx.message.text.trim();
    if (text !== '/skip') {
      ctx.scene.state.profileData.coverLetter = text;
    }

    // Save profile
    const profile = saveProfile(ctx.scene.state.profileData);

    await ctx.reply(
      `✅ *Profile Saved Successfully!*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 *Name:* ${profile.fullName}\n` +
      `📧 *Email:* ${profile.email}\n` +
      `📱 *Phone:* ${profile.phone}\n` +
      `🛠️ *Skills:* ${profile.skills?.join(', ')}\n` +
      `📅 *Experience:* ${profile.experience} years\n` +
      `💼 *Titles:* ${profile.jobTitles?.join(', ')}\n` +
      `📍 *Locations:* ${profile.locations?.join(', ')}\n` +
      `📄 *Resume:* ${profile.resumePath ? '✅' : '❌'}\n` +
      `📝 *Cover Letter:* ${profile.coverLetter ? '✅' : '❌'}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Use /search to configure your job search, then /apply to start!`,
      { parse_mode: 'Markdown' }
    );

    return ctx.scene.leave();
  }
);

// ── Scene-level commands ────────────────────────────────
profileScene.command('cancel', async (ctx) => {
  await ctx.reply('❌ Profile setup cancelled.\nSend /profile to try again.');
  return ctx.scene.leave();
});

profileScene.command('skip', async (ctx) => {
  // This is handled inside each step, but if somehow it leaks:
  return;
});

/**
 * Download a file from URL to local path.
 */
function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const file = fs.createWriteStream(destPath);

    protocol.get(url, (response) => {
      // Handle redirects
      if (response.statusCode === 301 || response.statusCode === 302) {
        downloadFile(response.headers.location, destPath).then(resolve).catch(reject);
        return;
      }
      response.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve(destPath);
      });
    }).on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
  });
}

module.exports = profileScene;
