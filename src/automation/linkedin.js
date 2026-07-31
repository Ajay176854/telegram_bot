/**
 * LinkedIn Automation — search & apply to ALL jobs on LinkedIn.
 *
 * Now handles:
 * - LinkedIn Easy Apply (multi-step modal)
 * - External company application links (redirects to company sites)
 * - Smart Q&A answering from CV for all form fields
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
  safeWaitForSelector,
} = require('./browser');
const { fillAllFormFields, handleMultiStepForm, findButton, detectFormPlatform } = require('./formFiller');
const { saveApplication, isAlreadyApplied } = require('../services/applicationStore');
const { getProfile } = require('../services/profileStore');
const { answerQuestion, pickBestOption, CV } = require('../services/cvKnowledge');

const LINKEDIN_BASE_URL = 'https://www.linkedin.com';

/**
 * Login to LinkedIn.
 */
async function loginToLinkedIn(page) {
  if (!config.LINKEDIN_EMAIL || !config.LINKEDIN_PASSWORD) {
    logger.warn('LinkedIn credentials not configured — skipping login');
    return false;
  }

  try {
    const cookiesLoaded = await loadCookies(page, 'linkedin');
    if (cookiesLoaded) {
      await page.goto(`${LINKEDIN_BASE_URL}/feed/`, { waitUntil: 'networkidle2', timeout: 30000 });
      await randomDelay(3000, 5000);
      const feedContent = await safeWaitForSelector(page, '.feed-identity-module, .global-nav__me', 5000);
      if (feedContent) {
        logger.success('LinkedIn: Already logged in via cookies');
        return true;
      }
    }

    await page.goto(`${LINKEDIN_BASE_URL}/login`, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 4000);

    const usernameInput = await safeWaitForSelector(page, '#username', 5000);
    if (usernameInput) {
      await humanType(page, '#username', config.LINKEDIN_EMAIL);
      await randomDelay(500, 1500);
      await humanType(page, '#password', config.LINKEDIN_PASSWORD);
      await randomDelay(1000, 2000);

      const signInBtn = await safeWaitForSelector(page, 'button[type="submit"]', 3000);
      if (signInBtn) {
        await signInBtn.click();
        await randomDelay(5000, 8000);
      }
    }

    const challengeEl = await safeWaitForSelector(page, '#input__email_verification_pin, .checkpoint__challenge', 5000);
    if (challengeEl) {
      logger.warn('LinkedIn: Security verification required — please complete manually');
      await takeScreenshot(page, 'linkedin_security_challenge');
      await randomDelay(30000, 60000);
    }

    await saveCookies(page, 'linkedin');
    logger.success('LinkedIn: Login successful');
    return true;
  } catch (err) {
    logger.error('LinkedIn login error:', err.message);
    await takeScreenshot(page, 'linkedin_login_error');
    return false;
  }
}

/**
 * Search for ALL jobs on LinkedIn (handles comma-separated keywords and locations).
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
        `${LINKEDIN_BASE_URL}/jobs/search/?keywords=${encodeURIComponent(kw)}` +
        `&location=${encodeURIComponent(loc)}`;

      logger.info(`LinkedIn: Searching — "${kw}" in "${loc}"`);

      try {
        await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 30000 });
        await randomDelay(2000, 4000);

        const jobs = await page.evaluate(() => {
          const cards = document.querySelectorAll(
            '.base-card, .base-search-card, ul.jobs-search__results-list > li, .jobs-search-results__list-item, .job-card-container'
          );
          const results = [];

          if (cards.length > 0) {
            cards.forEach((card) => {
              const titleEl = card.querySelector('a[href*="/jobs/view/"], .base-card__full-link, .job-card-list__title, .job-card-container__link');
              const companyEl = card.querySelector('.base-search-card__subtitle, .job-card-container__primary-description, h4 a, .artdeco-entity-lockup__subtitle');
              const locationEl = card.querySelector('.job-search-card__location, .job-card-container__metadata-item, .artdeco-entity-lockup__caption');

              const url = titleEl ? titleEl.href : '';
              if (titleEl && url) {
                results.push({
                  title: titleEl.textContent.trim(),
                  company: companyEl ? companyEl.textContent.trim() : 'Unknown',
                  location: locationEl ? locationEl.textContent.trim() : 'Unknown',
                  url: url,
                });
              }
            });
          }

          // Fallback: if card containers failed, find direct job links
          if (results.length === 0) {
            const links = Array.from(document.querySelectorAll('a[href*="/jobs/view/"]'));
            links.forEach((a) => {
              if (a.href && a.textContent.trim()) {
                results.push({
                  title: a.textContent.trim(),
                  company: 'LinkedIn Job',
                  location: 'India',
                  url: a.href,
                });
              }
            });
          }

          return results;
        });

        for (const j of jobs) {
          if (!seenUrls.has(j.url)) {
            seenUrls.add(j.url);
            allJobs.push(j);
          }
        }
      } catch (err) {
        logger.warn(`LinkedIn search error for "${kw}" in "${loc}":`, err.message);
      }
    }
  }

  logger.info(`LinkedIn: Found ${allJobs.length} total unique jobs`);
  return allJobs;
}

/**
 * Handle LinkedIn Easy Apply modal — with smart CV-based answering.
 */
async function handleEasyApply(page, profile) {
  let maxSteps = 20;
  let submitted = false;

  while (maxSteps > 0) {
    maxSteps--;
    await randomDelay(1500, 3000);

    // ── Fill all standard form fields using formFiller ──
    await fillAllFormFields(page, profile.resumePath);

    // ── Handle LinkedIn-specific form elements ─────────

    // LinkedIn's custom text inputs with aria-labels
    const linkedInInputs = await page.$$('.artdeco-text-input--input, .fb-single-line-text__input');
    for (const input of linkedInInputs) {
      try {
        const { value, label } = await page.evaluate((el) => ({
          value: el.value,
          label: el.getAttribute('aria-label') || el.placeholder || '',
        }), input);

        if (!value && label) {
          const answer = answerQuestion(label);
          if (answer && answer !== 'N/A') {
            await input.click({ clickCount: 3 });
            await input.type(answer, { delay: 30 });
            await randomDelay(200, 500);
          }
        }
      } catch (e) {}
    }

    // LinkedIn's custom dropdowns (artdeco-dropdown)
    const linkedInSelects = await page.$$('select, .artdeco-dropdown__trigger');
    for (const select of linkedInSelects) {
      try {
        const tagName = await page.evaluate((el) => el.tagName, select);
        if (tagName === 'SELECT') {
          const { selectedValue, options, label } = await page.evaluate((el) => ({
            selectedValue: el.value,
            options: Array.from(el.options).map((o) => ({ value: o.value, text: o.text.trim() })),
            label: el.getAttribute('aria-label') || '',
          }), select);

          if (!selectedValue || options.findIndex(o => o.value === selectedValue) <= 0) {
            const optTexts = options.map(o => o.text);
            const bestIdx = pickBestOption(label, optTexts);
            if (bestIdx >= 0 && bestIdx < options.length) {
              await select.select(options[bestIdx].value);
              await randomDelay(200, 500);
            }
          }
        }
      } catch (e) {}
    }

    // ── Check for Submit button ─────────────────────
    const submitBtn = await safeWaitForSelector(
      page,
      'button[aria-label*="Submit application"], button[aria-label*="Submit"], button:has-text("Submit application")',
      2000
    );
    if (submitBtn) {
      await submitBtn.click();
      await randomDelay(3000, 5000);
      submitted = true;
      break;
    }

    // ── Check for Review button ─────────────────────
    const reviewBtn = await safeWaitForSelector(
      page,
      'button[aria-label*="Review"], button:has-text("Review")',
      1500
    );
    if (reviewBtn) {
      await reviewBtn.click();
      await randomDelay(2000, 3000);
      continue;
    }

    // ── Check for Next/Continue button ──────────────
    const nextBtn = await safeWaitForSelector(
      page,
      'button[aria-label*="Continue"], button[aria-label*="Next"], button:has-text("Next"), button:has-text("Continue")',
      2000
    );
    if (nextBtn) {
      await nextBtn.click();
      await randomDelay(2000, 3000);
      continue;
    }

    break;
  }

  // Dismiss post-apply modal
  const dismissBtn = await safeWaitForSelector(page, 'button[aria-label="Dismiss"], button:has-text("Done")', 3000);
  if (dismissBtn) await dismissBtn.click();

  return submitted;
}

/**
 * Apply to a single job — handles Easy Apply + external forms.
 */
async function applyToJob(page, job, profile) {
  try {
    if (isAlreadyApplied(job.url)) {
      return { status: 'skipped', errorReason: 'Already applied' };
    }

    if (job.url) {
      await page.goto(job.url, { waitUntil: 'networkidle2', timeout: 30000 });
    }
    await randomDelay(2000, 4000);

    // ── Check for Easy Apply button ─────────────────
    const easyApplyBtn = await safeWaitForSelector(
      page,
      '.jobs-apply-button, button.jobs-apply-button--top-card, .jobs-s-apply button',
      5000
    );

    if (easyApplyBtn) {
      const btnText = await page.evaluate((el) => el.textContent.trim(), easyApplyBtn);

      if (btnText.toLowerCase().includes('easy apply')) {
        // ── EASY APPLY ──────────────────────────────
        logger.info(`  📌 LinkedIn Easy Apply`);
        await easyApplyBtn.click();
        await randomDelay(3000, 5000);

        const submitted = await handleEasyApply(page, profile);
        return { status: submitted ? 'applied' : 'skipped', errorReason: submitted ? null : 'Could not complete Easy Apply' };
      } else {
        // ── EXTERNAL APPLY ──────────────────────────
        logger.info(`  🌐 LinkedIn external apply`);
        const pagesBefore = (await page.browser().pages()).length;

        await easyApplyBtn.click();
        await randomDelay(4000, 6000);

        const pagesAfter = await page.browser().pages();
        let targetPage = page;

        if (pagesAfter.length > pagesBefore) {
          targetPage = pagesAfter[pagesAfter.length - 1];
          await targetPage.bringToFront();
          await randomDelay(3000, 5000);

          const platform = await detectFormPlatform(targetPage);
          logger.info(`  📋 External form (${platform}): ${targetPage.url()}`);

          const submitted = await handleMultiStepForm(targetPage, profile.resumePath, 20);

          try { await targetPage.close(); } catch (e) {}

          return { status: submitted ? 'applied' : 'skipped', errorReason: submitted ? null : 'Could not complete external form' };
        }

        // No new tab — might be an in-page redirect
        const submitted = await handleMultiStepForm(page, profile.resumePath, 20);
        return { status: submitted ? 'applied' : 'skipped', errorReason: submitted ? null : 'Could not complete form' };
      }
    }

    // ── Try any Apply link/button ───────────────────
    const applyLink = await safeWaitForSelector(
      page,
      'a[href*="apply"], a.jobs-apply-button, [data-control-name*="apply"]',
      3000
    );

    if (applyLink) {
      logger.info(`  🌐 External apply link`);
      const pagesBefore = (await page.browser().pages()).length;
      await applyLink.click();
      await randomDelay(4000, 6000);

      const pagesAfter = await page.browser().pages();
      let targetPage = pagesAfter.length > pagesBefore ? pagesAfter[pagesAfter.length - 1] : page;

      if (targetPage !== page) {
        await targetPage.bringToFront();
        await randomDelay(3000, 5000);
      }

      const submitted = await handleMultiStepForm(targetPage, profile.resumePath, 20);

      if (targetPage !== page) {
        try { await targetPage.close(); } catch (e) {}
      }

      return { status: submitted ? 'applied' : 'skipped', errorReason: submitted ? null : 'Could not complete external form' };
    }

    return { status: 'skipped', errorReason: 'No Apply button found' };
  } catch (err) {
    logger.error(`LinkedIn apply error for ${job.title}:`, err.message);
    await takeScreenshot(page, `linkedin_apply_error_${Date.now()}`);
    return { status: 'failed', errorReason: err.message };
  }
}

/**
 * Run the full LinkedIn automation — applies to ALL jobs.
 */
async function runLinkedInAutomation(keywords, location, onProgress) {
  const profile = getProfile();
  if (!profile) throw new Error('Profile not set up. Use /profile first.');

  const startTime = Date.now();
  let browser, page;
  const results = { platform: 'LinkedIn', applied: 0, skipped: 0, failed: 0, duration: 0 };

  try {
    ({ browser, page } = await launchBrowser());

    const loggedIn = await loginToLinkedIn(page);
    if (!loggedIn) {
      logger.error('LinkedIn: Login failed — cannot proceed');
      results.duration = (Date.now() - startTime) / 1000;
      return results;
    }

    const jobs = await searchJobs(page, keywords, location);
    if (jobs.length === 0) {
      logger.warn('LinkedIn: No jobs found');
      results.duration = (Date.now() - startTime) / 1000;
      return results;
    }

    const limit = Math.min(jobs.length, config.MAX_APPLICATIONS_PER_RUN);
    logger.info(`LinkedIn: Attempting to apply to ${limit} jobs (ALL types)`);

    for (let i = 0; i < limit; i++) {
      const job = jobs[i];
      logger.info(`LinkedIn [${i + 1}/${limit}]: ${job.title} @ ${job.company}`);

      const result = await applyToJob(page, job, profile);

      const app = saveApplication({
        jobTitle: job.title,
        company: job.company,
        platform: 'linkedin',
        jobUrl: job.url,
        location: job.location,
        status: result.status,
        errorReason: result.errorReason,
      });

      results[result.status]++;
      if (onProgress) {
        try { await onProgress(app, i + 1, limit); } catch (e) {}
      }

      await randomDelay(config.APPLICATION_DELAY_MS, config.APPLICATION_DELAY_MS + 3000);
    }

    await saveCookies(page, 'linkedin');
  } catch (err) {
    logger.error('LinkedIn automation error:', err.message);
  } finally {
    await closeBrowser(browser);
  }

  results.duration = (Date.now() - startTime) / 1000;
  logger.success(`LinkedIn: Done — Applied: ${results.applied}, Skipped: ${results.skipped}, Failed: ${results.failed}`);
  return results;
}

module.exports = { runLinkedInAutomation };
