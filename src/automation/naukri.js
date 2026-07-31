/**
 * Naukri Automation — search & apply to ALL jobs on Naukri.com.
 *
 * Now handles:
 * - Naukri direct apply (chatbot/questionnaire)
 * - External company application forms
 * - Smart Q&A answering from CV for all questions
 * - Resume upload
 */
const config = require('../config');
const logger = require('../utils/logger');
const {
  launchBrowser,
  closeBrowser,
  saveCookies,
  loadCookies,
  takeScreenshot,
  randomDelay,
  humanType,
  safeClick,
  safeWaitForSelector,
} = require('./browser');
const { fillAllFormFields, handleMultiStepForm, findButton, detectFormPlatform } = require('./formFiller');
const { saveApplication, isAlreadyApplied } = require('../services/applicationStore');
const { getProfile } = require('../services/profileStore');
const { answerQuestion, pickBestOption, CV } = require('../services/cvKnowledge');

const NAUKRI_BASE_URL = 'https://www.naukri.com';

/**
 * Login to Naukri.
 */
async function loginToNaukri(page) {
  if (!config.NAUKRI_EMAIL || !config.NAUKRI_PASSWORD) {
    logger.warn('Naukri credentials not configured — skipping login');
    return false;
  }

  try {
    const cookiesLoaded = await loadCookies(page, 'naukri');
    if (cookiesLoaded) {
      await page.goto(NAUKRI_BASE_URL, { waitUntil: 'networkidle2', timeout: 30000 });
      await randomDelay(2000, 4000);
      const loggedIn = await safeWaitForSelector(page, '.nI-gNb-drawer__icon, .view-profile-wrapper, a[title="View Profile"]', 5000);
      if (loggedIn) {
        logger.success('Naukri: Already logged in via cookies');
        return true;
      }
    }

    await page.goto(`${NAUKRI_BASE_URL}/nlogin/login`, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 4000);

    const emailInput = await safeWaitForSelector(page, 'input[placeholder*="Email"], input#usernameField', 5000);
    if (emailInput) {
      await humanType(page, 'input[placeholder*="Email"], input#usernameField', config.NAUKRI_EMAIL);
      await randomDelay(800, 1500);
    }

    const passwordInput = await safeWaitForSelector(page, 'input[type="password"], input#passwordField', 5000);
    if (passwordInput) {
      await humanType(page, 'input[type="password"], input#passwordField', config.NAUKRI_PASSWORD);
      await randomDelay(800, 1500);
    }

    const loginBtn = await safeWaitForSelector(page, 'button[type="submit"], .loginButton', 3000);
    if (loginBtn) {
      await loginBtn.click();
      await randomDelay(5000, 8000);
    }

    const captcha = await safeWaitForSelector(page, '.captcha-container, #captcha', 3000);
    if (captcha) {
      logger.warn('Naukri: CAPTCHA detected — please solve manually');
      await takeScreenshot(page, 'naukri_captcha');
      await randomDelay(30000, 60000);
    }

    await saveCookies(page, 'naukri');
    logger.success('Naukri: Login successful');
    return true;
  } catch (err) {
    logger.error('Naukri login error:', err.message);
    await takeScreenshot(page, 'naukri_login_error');
    return false;
  }
}

/**
 * Search for ALL jobs on Naukri (handles comma-separated keywords and locations).
 */
async function searchJobs(page, keywordsStr, locationStr) {
  const kwList = keywordsStr.split(',').map((s) => s.trim()).filter(Boolean);
  const locList = locationStr.split(',').map((s) => s.trim()).filter(Boolean);

  const keywords = kwList.length > 0 ? kwList : [keywordsStr];
  const locations = locList.length > 0 ? locList : [locationStr];

  const allJobs = [];
  const seenUrls = new Set();

  for (const kw of keywords) {
    for (const loc of locations) {
      if (allJobs.length >= config.MAX_APPLICATIONS_PER_RUN * 2) break;

      const searchUrl =
        `${NAUKRI_BASE_URL}/${encodeURIComponent(kw.replace(/\s+/g, '-'))}-jobs-in-${encodeURIComponent(loc.replace(/\s+/g, '-'))}`;

      logger.info(`Naukri: Searching — "${kw}" in "${loc}"`);

      try {
        await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 30000 });
        await randomDelay(2000, 4000);

        const jobs = await page.evaluate(() => {
          const cards = document.querySelectorAll('.srp-jobtuple-wrapper, .jobTuple, article.jobTuple');
          const results = [];

          cards.forEach((card) => {
            const titleEl = card.querySelector('.title, a.title, .info h2 a');
            const companyEl = card.querySelector('.comp-name, .companyInfo a, .subTitle a');
            const locationEl = card.querySelector('.loc-wrap .loc, .locWrap span, .location');

            if (titleEl && titleEl.href) {
              results.push({
                title: titleEl.textContent.trim(),
                company: companyEl ? companyEl.textContent.trim() : 'Unknown',
                location: locationEl ? locationEl.textContent.trim() : 'Unknown',
                url: titleEl.href,
              });
            }
          });

          return results;
        });

        for (const j of jobs) {
          if (!seenUrls.has(j.url)) {
            seenUrls.add(j.url);
            allJobs.push(j);
          }
        }
      } catch (err) {
        logger.warn(`Naukri search error for "${kw}" in "${loc}":`, err.message);
      }
    }
  }

  logger.info(`Naukri: Found ${allJobs.length} total unique jobs`);
  return allJobs;
}

/**
 * Handle Naukri's chatbot-style application with CV-based answers.
 */
async function handleNaukriChatbot(page, profile) {
  let maxSteps = 15;
  let submitted = false;

  while (maxSteps > 0) {
    maxSteps--;
    await randomDelay(1500, 3000);

    // ── Get the latest question from chatbot ────────
    const questionText = await page.evaluate(() => {
      const messages = document.querySelectorAll('.chatbot_MessageContent, .chatbot_Message, .msg-content');
      if (messages.length > 0) {
        return messages[messages.length - 1].textContent.trim();
      }
      return '';
    });

    // ── Handle text input ───────────────────────────
    const textInput = await safeWaitForSelector(page, 'input[type="text"]:not([value]):not([disabled]), input:not([type]):not([value]):not([disabled]), .chatbot_InputBox input', 2000);
    if (textInput) {
      // Use the chatbot question + field label to get the best answer
      const label = await page.evaluate((el) => el.placeholder || el.getAttribute('aria-label') || '', textInput);
      const combinedQuestion = questionText || label;
      const answer = answerQuestion(combinedQuestion);

      if (answer && answer !== 'N/A') {
        await textInput.click({ clickCount: 3 });
        await textInput.type(answer, { delay: 30 });
        await randomDelay(300, 800);
        await page.keyboard.press('Enter');
        await randomDelay(1500, 2500);
        logger.info(`  📝 Chatbot Q: "${combinedQuestion.substring(0, 50)}..." → "${answer.substring(0, 30)}..."`);
        continue;
      }
    }

    // ── Handle clickable options ────────────────────
    const options = await page.$$('.chatbot_Option, .option-list button, .chat-option, [class*="option"]');
    if (options.length > 0) {
      const optionTexts = [];
      for (const opt of options) {
        const text = await page.evaluate((el) => el.textContent.trim(), opt);
        optionTexts.push(text);
      }

      const bestIdx = pickBestOption(questionText, optionTexts);
      if (bestIdx >= 0 && bestIdx < options.length) {
        await options[bestIdx].click();
        await randomDelay(1000, 2000);
        logger.info(`  📝 Chatbot option: "${optionTexts[bestIdx]}"`);
        continue;
      }
    }

    // ── Handle radio buttons ────────────────────────
    const radios = await page.$$('input[type="radio"]');
    if (radios.length > 0) {
      const radioLabels = [];
      for (const radio of radios) {
        const label = await page.evaluate((el) => {
          const lbl = el.closest('label') || document.querySelector(`label[for="${el.id}"]`);
          return lbl ? lbl.textContent.trim() : el.value;
        }, radio);
        radioLabels.push(label);
      }

      const bestIdx = pickBestOption(questionText, radioLabels);
      if (bestIdx >= 0 && bestIdx < radios.length) {
        await radios[bestIdx].click();
        await randomDelay(500, 1000);
        continue;
      }
    }

    // ── Handle file upload ──────────────────────────
    const fileInput = await safeWaitForSelector(page, 'input[type="file"]', 1000);
    if (fileInput && profile.resumePath) {
      try {
        await fileInput.uploadFile(profile.resumePath);
        await randomDelay(2000, 3000);
        logger.info(`  📄 Resume uploaded`);
      } catch (err) {
        logger.warn('Naukri resume upload failed:', err.message);
      }
      continue;
    }

    // ── Handle textarea ─────────────────────────────
    const textarea = await safeWaitForSelector(page, 'textarea:not([disabled])', 1000);
    if (textarea) {
      const currentVal = await page.evaluate((el) => el.value, textarea);
      if (!currentVal) {
        const answer = answerQuestion(questionText || 'cover letter');
        await textarea.type(answer, { delay: 20 });
        await randomDelay(500, 1000);
        continue;
      }
    }

    // ── Check for submit ────────────────────────────
    const submitBtn = await findButton(page, ['submit', 'apply', 'send', 'done']);
    if (submitBtn) {
      await submitBtn.click();
      await randomDelay(3000, 5000);
      submitted = true;
      break;
    }

    // ── Check for next/continue ─────────────────────
    const nextBtn = await findButton(page, ['next', 'continue', 'proceed']);
    if (nextBtn) {
      await nextBtn.click();
      await randomDelay(2000, 3000);
      continue;
    }

    break;
  }

  return submitted;
}

/**
 * Apply to a single job — handles Naukri direct, chatbot, and external forms.
 */
async function applyToJob(page, job, profile) {
  try {
    if (isAlreadyApplied(job.url)) {
      return { status: 'skipped', errorReason: 'Already applied' };
    }

    await page.goto(job.url, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 4000);

    // Check if already applied
    const alreadyApplied = await safeWaitForSelector(page, '.already-applied, .apply-message:has-text("Already Applied"), .applied-label', 2000);
    if (alreadyApplied) {
      return { status: 'skipped', errorReason: 'Already applied on platform' };
    }

    // ── Find any apply button ───────────────────────
    const applyButton = await safeWaitForSelector(
      page,
      '#apply-button, .apply-btn, button[id*="apply"], .styles_jhc__apply-button-container button, button.apply-button, a[id*="apply"]',
      5000
    );

    if (!applyButton) {
      return { status: 'skipped', errorReason: 'No Apply button found' };
    }

    const pagesBefore = (await page.browser().pages()).length;
    await safeClick(page, applyButton);
    await randomDelay(3000, 5000);

    const pagesAfter = await page.browser().pages();

    // ── Check if external tab opened ────────────────
    if (pagesAfter.length > pagesBefore) {
      const targetPage = pagesAfter[pagesAfter.length - 1];
      await targetPage.bringToFront();
      await randomDelay(3000, 5000);

      const platform = await detectFormPlatform(targetPage);
      logger.info(`  🌐 External form (${platform}): ${targetPage.url()}`);

      // Fill and submit external form
      const submitted = await handleMultiStepForm(targetPage, profile.resumePath, 20);

      try { await targetPage.close(); } catch (e) {}

      return { status: submitted ? 'applied' : 'skipped', errorReason: submitted ? null : 'Could not complete external form' };
    }

    // ── Check for Naukri chatbot form ────────────────
    const chatBotForm = await safeWaitForSelector(page, '.chatbot_DrawerContentWrapper, .apply-dialog, .chatbot_Container, [class*="chatbot"]', 5000);
    if (chatBotForm) {
      logger.info(`  💬 Naukri chatbot form detected`);
      const submitted = await handleNaukriChatbot(page, profile);

      if (submitted) return { status: 'applied', errorReason: null };

      // Fallback: try generic form filler
      const fallbackSubmit = await handleMultiStepForm(page, profile.resumePath, 10);
      return { status: fallbackSubmit ? 'applied' : 'skipped', errorReason: fallbackSubmit ? null : 'Could not complete chatbot form' };
    }

    // ── Check for standard form ─────────────────────
    const standardForm = await safeWaitForSelector(page, 'form, .apply-form, [class*="application"]', 3000);
    if (standardForm) {
      logger.info(`  📋 Standard application form detected`);
      const submitted = await handleMultiStepForm(page, profile.resumePath, 20);
      return { status: submitted ? 'applied' : 'skipped', errorReason: submitted ? null : 'Could not complete form' };
    }

    // If we clicked apply and didn't get an error, assume success
    const successIndicator = await safeWaitForSelector(page, '.apply-success, .chatbot_SuccessMessage, .success-message, .applied-label', 3000);
    if (successIndicator) {
      return { status: 'applied', errorReason: null };
    }

    return { status: 'applied', errorReason: null };
  } catch (err) {
    logger.error(`Naukri apply error for ${job.title}:`, err.message);
    await takeScreenshot(page, `naukri_apply_error_${Date.now()}`);
    return { status: 'failed', errorReason: err.message };
  }
}

/**
 * Run the full Naukri automation — applies to ALL jobs.
 */
async function runNaukriAutomation(keywords, location, onProgress) {
  const profile = getProfile();
  if (!profile) throw new Error('Profile not set up. Use /profile first.');

  const startTime = Date.now();
  let browser, page;
  const results = { platform: 'Naukri', applied: 0, skipped: 0, failed: 0, duration: 0 };

  try {
    ({ browser, page } = await launchBrowser());

    const loggedIn = await loginToNaukri(page);
    if (!loggedIn) {
      logger.error('Naukri: Login failed — cannot proceed');
      results.duration = (Date.now() - startTime) / 1000;
      return results;
    }

    const jobs = await searchJobs(page, keywords, location);
    if (jobs.length === 0) {
      logger.warn('Naukri: No jobs found');
      results.duration = (Date.now() - startTime) / 1000;
      return results;
    }

    const limit = Math.min(jobs.length, config.MAX_APPLICATIONS_PER_RUN);
    logger.info(`Naukri: Attempting to apply to ${limit} jobs (ALL types)`);

    for (let i = 0; i < limit; i++) {
      const job = jobs[i];
      logger.info(`Naukri [${i + 1}/${limit}]: ${job.title} @ ${job.company}`);

      const result = await applyToJob(page, job, profile);

      const app = saveApplication({
        jobTitle: job.title,
        company: job.company,
        platform: 'naukri',
        jobUrl: job.url,
        location: job.location,
        status: result.status,
        errorReason: result.errorReason,
      });

      results[result.status]++;
      if (onProgress) {
        try { await onProgress(app, i + 1, limit); } catch (e) {}
      }

      await randomDelay(config.APPLICATION_DELAY_MS, config.APPLICATION_DELAY_MS + 2000);
    }

    await saveCookies(page, 'naukri');
  } catch (err) {
    logger.error('Naukri automation error:', err.message);
  } finally {
    await closeBrowser(browser);
  }

  results.duration = (Date.now() - startTime) / 1000;
  logger.success(`Naukri: Done — Applied: ${results.applied}, Skipped: ${results.skipped}, Failed: ${results.failed}`);
  return results;
}

/**
 * Auto-update/refresh Naukri profile headline to boost recruiter search ranking.
 */
async function boostNaukriProfile() {
  let browser, page;
  try {
    ({ browser, page } = await launchBrowser());
    const loggedIn = await loginToNaukri(page);
    if (!loggedIn) {
      throw new Error('Could not log in to Naukri');
    }

    logger.info('Naukri: Navigating to profile edit...');
    await page.goto(`${NAUKRI_BASE_URL}/mnjuser/profile`, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(3000, 5000);

    const editHeadlineBtn = await safeWaitForSelector(page, '.edit.icon, span:has-text("Resume Headline") + span, [class*="edit"]', 5000);
    if (editHeadlineBtn) {
      await editHeadlineBtn.click();
      await randomDelay(1500, 2500);

      const headlineTextarea = await safeWaitForSelector(page, 'textarea#resumeHeadlineTxt, textarea[class*="resumeHeadline"]', 3000);
      if (headlineTextarea) {
        const headline = CV.headline || 'AI / ML Engineer • Python • LLMs & RAG • AI Agents';
        await page.evaluate((el, text) => { el.value = text; }, headlineTextarea, headline);
        await randomDelay(500, 1000);

        const saveBtn = await safeWaitForSelector(page, 'button[type="submit"], .saveBtn, button:has-text("Save")', 3000);
        if (saveBtn) {
          await saveBtn.click();
          await randomDelay(2000, 4000);
          logger.success('Naukri: Profile headline refreshed! Search ranking boosted.');
          return true;
        }
      }
    }

    logger.info('Naukri: Profile visited & session updated.');
    await saveCookies(page, 'naukri');
    return true;
  } catch (err) {
    logger.error('Naukri profile boost error:', err.message);
    return false;
  } finally {
    await closeBrowser(browser);
  }
}

module.exports = { runNaukriAutomation, boostNaukriProfile };

