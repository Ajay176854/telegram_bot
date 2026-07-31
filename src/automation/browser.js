/**
 * Browser Manager — shared Puppeteer browser instance with
 * stealth plugins, anti-detection, and cookie persistence.
 */
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const logger = require('../utils/logger');

// Apply stealth plugin to avoid bot detection
puppeteer.use(StealthPlugin());

// ── User-Agent pool for rotation ────────────────────────
const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
];

/**
 * Get a random user agent from the pool.
 */
function getRandomUserAgent() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

/**
 * Random delay between actions to mimic human behavior.
 * @param {number} min - Minimum delay in ms
 * @param {number} max - Maximum delay in ms
 */
async function randomDelay(min = 1000, max = 3000) {
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  await new Promise((resolve) => setTimeout(resolve, delay));
}

/**
 * Human-like typing into an input field.
 * @param {object} page - Puppeteer page
 * @param {string} selector - CSS selector
 * @param {string} text - Text to type
 */
async function humanType(page, selector, text) {
  await page.click(selector, { clickCount: 3 }); // Select all existing text
  await randomDelay(200, 500);
  for (const char of text) {
    await page.type(selector, char, {
      delay: Math.floor(Math.random() * 100) + 30,
    });
  }
}

/**
 * Safely click an element by scrolling it into view with a JS fallback.
 * @param {object} page
 * @param {object} element
 */
async function safeClick(page, element) {
  if (!element) return;
  try {
    await page.evaluate((el) => {
      if (el.scrollIntoView) el.scrollIntoView({ block: 'center', inline: 'center' });
    }, element);
    await randomDelay(300, 600);
    await element.click();
  } catch (err) {
    try {
      await page.evaluate((el) => el.click(), element);
    } catch (e) {}
  }
}

/**
 * Ensure required directories exist.
 */
function ensureDirs() {
  const dirs = [config.DATA_DIR, config.RESUME_DIR, config.SCREENSHOTS_DIR, config.COOKIES_DIR];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * Launch a new Puppeteer browser with stealth settings.
 * @returns {Promise<object>} { browser, page }
 */
async function launchBrowser() {
  ensureDirs();

  const userAgent = getRandomUserAgent();
  const viewportWidth = 1280 + Math.floor(Math.random() * 200);
  const viewportHeight = 800 + Math.floor(Math.random() * 100);

  logger.info(`Launching browser (headless: ${config.HEADLESS_MODE})`);

  let browser;

  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const chromium = require('@sparticuz/chromium');
    const puppeteerCore = require('puppeteer-core');

    browser = await puppeteerCore.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    });
  } else {
    const launchOptions = {
      headless: config.HEADLESS_MODE ? 'new' : false,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled',
        `--window-size=${viewportWidth},${viewportHeight}`,
        '--disable-web-security',
        '--disable-features=VizDisplayCompositor',
      ],
      defaultViewport: {
        width: viewportWidth,
        height: viewportHeight,
      },
    };

    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
      launchOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
    }

    browser = await puppeteer.launch(launchOptions);
  }

  const page = await browser.newPage();
  await page.setUserAgent(userAgent);

  // Override navigator.webdriver
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    // Override plugins length
    Object.defineProperty(navigator, 'plugins', {
      get: () => [1, 2, 3, 4, 5],
    });
    // Override languages
    Object.defineProperty(navigator, 'languages', {
      get: () => ['en-US', 'en', 'hi'],
    });
  });

  logger.success('Browser launched successfully');
  return { browser, page };
}

/**
 * Save cookies for a platform to persist login sessions.
 * @param {object} page - Puppeteer page
 * @param {string} platform - 'indeed' | 'linkedin' | 'naukri'
 */
async function saveCookies(page, platform) {
  ensureDirs();
  const cookies = await page.cookies();
  const cookiePath = path.join(config.COOKIES_DIR, `${platform}_cookies.json`);
  fs.writeFileSync(cookiePath, JSON.stringify(cookies, null, 2));
  logger.info(`Cookies saved for ${platform}`);
}

/**
 * Load saved cookies for a platform.
 * @param {object} page - Puppeteer page
 * @param {string} platform - 'indeed' | 'linkedin' | 'naukri'
 * @returns {boolean} Whether cookies were loaded
 */
async function loadCookies(page, platform) {
  const cookiePath = path.join(config.COOKIES_DIR, `${platform}_cookies.json`);
  if (fs.existsSync(cookiePath)) {
    try {
      const cookies = JSON.parse(fs.readFileSync(cookiePath, 'utf-8'));
      await page.setCookie(...cookies);
      logger.info(`Cookies loaded for ${platform}`);
      return true;
    } catch (err) {
      logger.warn(`Failed to load cookies for ${platform}:`, err.message);
      return false;
    }
  }
  return false;
}

/**
 * Take a screenshot for debugging.
 * @param {object} page - Puppeteer page
 * @param {string} name - Screenshot name
 */
async function takeScreenshot(page, name) {
  ensureDirs();
  const filename = `${name}_${Date.now()}.png`;
  const filepath = path.join(config.SCREENSHOTS_DIR, filename);
  await page.screenshot({ path: filepath, fullPage: false });
  logger.info(`Screenshot saved: ${filename}`);
  return filepath;
}

/**
 * Safely close the browser.
 * @param {object} browser
 */
async function closeBrowser(browser) {
  if (browser) {
    try {
      await browser.close();
      logger.info('Browser closed');
    } catch (err) {
      logger.error('Error closing browser:', err.message);
    }
  }
}

/**
 * Wait for a selector with a timeout, returning null if not found.
 * @param {object} page
 * @param {string} selector
 * @param {number} timeout - ms
 * @returns {Promise<object|null>}
 */
async function safeWaitForSelector(page, selector, timeout = 5000) {
  try {
    return await page.waitForSelector(selector, { timeout });
  } catch {
    return null;
  }
}

module.exports = {
  launchBrowser,
  closeBrowser,
  saveCookies,
  loadCookies,
  takeScreenshot,
  randomDelay,
  humanType,
  safeClick,
  safeWaitForSelector,
  getRandomUserAgent,
};
