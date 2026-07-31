/**
 * Indeed Automation — search & apply to ALL jobs on Indeed.
 *
 * Now handles:
 * - Indeed Easy Apply (inline)
 * - External company application forms (Greenhouse, Lever, Workday, etc.)
 * - Multi-step application forms
 * - Smart Q&A answering from CV
 * - Resume upload on any form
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
const { CV } = require('../services/cvKnowledge');

const INDEED_BASE_URL = 'https://www.indeed.com';

/**
 * Login to Indeed.
 */
async function loginToIndeed(page) {
  if (!config.INDEED_EMAIL || !config.INDEED_PASSWORD) {
    logger.warn('Indeed credentials not configured — skipping login');
    return false;
  }

  try {
    const cookiesLoaded = await loadCookies(page, 'indeed');
    if (cookiesLoaded) {
      await page.goto(INDEED_BASE_URL, { waitUntil: 'networkidle2', timeout: 30000 });
      await randomDelay(2000, 4000);
      const profileMenu = await safeWaitForSelector(page, '[data-gnav-element-name="AccountMenu"]', 3000);
      if (profileMenu) {
        logger.success('Indeed: Already logged in via cookies');
        return true;
      }
    }

    await page.goto('https://secure.indeed.com/auth', { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 4000);

    const emailInput = await safeWaitForSelector(page, 'input[type="email"], #ifl-InputFormField-3', 5000);
    if (emailInput) {
      await humanType(page, 'input[type="email"], #ifl-InputFormField-3', config.INDEED_EMAIL);
      await randomDelay(1000, 2000);
      const submitBtn = await safeWaitForSelector(page, 'button[type="submit"]', 3000);
      if (submitBtn) await submitBtn.click();
      await randomDelay(3000, 5000);

      const passwordInput = await safeWaitForSelector(page, 'input[type="password"]', 5000);
      if (passwordInput) {
        await humanType(page, 'input[type="password"]', config.INDEED_PASSWORD);
        await randomDelay(1000, 2000);
        const loginBtn = await safeWaitForSelector(page, 'button[type="submit"]', 3000);
        if (loginBtn) await loginBtn.click();
        await randomDelay(3000, 5000);
      }
    }

    await saveCookies(page, 'indeed');
    logger.success('Indeed: Login successful');
    return true;
  } catch (err) {
    logger.error('Indeed login error:', err.message);
    await takeScreenshot(page, 'indeed_login_error');
    return false;
  }
}

/**
 * Search for ALL jobs on Indeed (handles comma-separated keywords and locations).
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

      const searchUrl = `${INDEED_BASE_URL}/jobs?q=${encodeURIComponent(kw)}&l=${encodeURIComponent(loc)}`;
      logger.info(`Indeed: Searching — "${kw}" in "${loc}"`);

      try {
        await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 30000 });
        await randomDelay(2000, 4000);

        const jobs = await page.evaluate(() => {
          const cards = document.querySelectorAll('.job_seen_beacon, .jobsearch-ResultsList > li, .resultContent');
          const results = [];

          cards.forEach((card) => {
            const titleEl = card.querySelector('h2.jobTitle a, .jobTitle > a, a[data-jk]');
            const companyEl = card.querySelector('[data-testid="company-name"], .companyName, .company');
            const locationEl = card.querySelector('[data-testid="text-location"], .companyLocation, .location');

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
        logger.warn(`Indeed search error for "${kw}" in "${loc}":`, err.message);
      }
    }
  }

  logger.info(`Indeed: Found ${allJobs.length} total unique jobs`);
  return allJobs;
}

/**
 * Apply to a single job — handles BOTH Easy Apply and external forms.
 */
async function applyToJob(page, job, profile) {
  try {
    if (isAlreadyApplied(job.url)) {
      return { status: 'skipped', errorReason: 'Already applied' };
    }

    await page.goto(job.url, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 4000);

    // ── Try Indeed Easy Apply first ─────────────────
    const easyApplyBtn = await safeWaitForSelector(
      page,
      '#indeedApplyButton, .jobsearch-IndeedApplyButton-newDesign, button[id*="indeedApply"], .ia-IndeedApplyButton',
      3000
    );

    if (easyApplyBtn) {
      logger.info(`  📌 Indeed Easy Apply detected`);
      await easyApplyBtn.click();
      await randomDelay(3000, 5000);

      // Handle Easy Apply multi-step form
      const submitted = await handleMultiStepForm(page, profile.resumePath, 15);
      return { status: submitted ? 'applied' : 'skipped', errorReason: submitted ? null : 'Could not complete Easy Apply form' };
    }

    // ── Try any "Apply" button (opens external site) ─
    const applyBtn = await safeWaitForSelector(
      page,
      'button[id*="apply"], a[id*="apply"], .jobsearch-ApplyButton, a[href*="apply"], button:has([class*="apply"])',
      3000
    );

    if (applyBtn) {
      logger.info(`  🌐 External application detected`);

      // Get current page count before clicking
      const pagesBefore = (await page.browser().pages()).length;

      await applyBtn.click();
      await randomDelay(4000, 6000);

      // Check if a new tab opened
      const pagesAfter = await page.browser().pages();
      let targetPage = page;

      if (pagesAfter.length > pagesBefore) {
        // Switch to the new tab (external application form)
        targetPage = pagesAfter[pagesAfter.length - 1];
        await targetPage.bringToFront();
        await randomDelay(3000, 5000);
        logger.info(`  🌐 Opened external form: ${targetPage.url()}`);
      }

      // Detect what kind of form this is
      const platform = await detectFormPlatform(targetPage);
      logger.info(`  📋 Form platform: ${platform}`);

      // Fill and submit the form
      const submitted = await handleMultiStepForm(targetPage, profile.resumePath, 20);

      // Close extra tab if we opened one
      if (targetPage !== page && pagesAfter.length > pagesBefore) {
        try { await targetPage.close(); } catch (e) {}
      }

      return { status: submitted ? 'applied' : 'skipped', errorReason: submitted ? null : 'Could not complete external form' };
    }

    return { status: 'skipped', errorReason: 'No Apply button found' };
  } catch (err) {
    logger.error(`Indeed apply error for ${job.title}:`, err.message);
    await takeScreenshot(page, `indeed_apply_error_${Date.now()}`);
    return { status: 'failed', errorReason: err.message };
  }
}

/**
 * Run the full Indeed automation flow — applies to ALL jobs.
 */
async function runIndeedAutomation(keywords, location, onProgress) {
  const profile = getProfile();
  if (!profile) throw new Error('Profile not set up. Use /profile first.');

  const startTime = Date.now();
  let browser, page;
  const results = { platform: 'Indeed', applied: 0, skipped: 0, failed: 0, duration: 0 };

  try {
    ({ browser, page } = await launchBrowser());
    await loginToIndeed(page);

    const jobs = await searchJobs(page, keywords, location);
    if (jobs.length === 0) {
      logger.warn('Indeed: No jobs found');
      results.duration = (Date.now() - startTime) / 1000;
      return results;
    }

    const limit = Math.min(jobs.length, config.MAX_APPLICATIONS_PER_RUN);
    logger.info(`Indeed: Attempting to apply to ${limit} jobs (ALL types)`);

    for (let i = 0; i < limit; i++) {
      const job = jobs[i];
      logger.info(`Indeed [${i + 1}/${limit}]: ${job.title} @ ${job.company}`);

      const result = await applyToJob(page, job, profile);

      const app = saveApplication({
        jobTitle: job.title,
        company: job.company,
        platform: 'indeed',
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
  } catch (err) {
    logger.error('Indeed automation error:', err.message);
  } finally {
    await closeBrowser(browser);
  }

  results.duration = (Date.now() - startTime) / 1000;
  logger.success(`Indeed: Done — Applied: ${results.applied}, Skipped: ${results.skipped}, Failed: ${results.failed}`);
  return results;
}

module.exports = { runIndeedAutomation };
