/**
 * Form Filler — universal job application form handler.
 *
 * Detects all form fields on a page (text inputs, selects,
 * textareas, radio buttons, checkboxes, file uploads) and
 * fills them intelligently using the CV knowledge base.
 *
 * Works on ANY job application form — Indeed, LinkedIn, Naukri,
 * company career pages, Greenhouse, Lever, Workday, etc.
 */
const { answerQuestion, pickBestOption, CV } = require('../services/cvKnowledge');
const { randomDelay, safeWaitForSelector } = require('./browser');
const logger = require('../utils/logger');

/**
 * Extract the label/question text for a form field.
 * Tries multiple strategies to find the associated label.
 *
 * @param {object} page - Puppeteer page
 * @param {object} element - Element handle
 * @returns {string} Label text
 */
async function getFieldLabel(page, element) {
  return await page.evaluate((el) => {
    // Strategy 1: <label for="id">
    if (el.id) {
      const label = document.querySelector(`label[for="${el.id}"]`);
      if (label) return label.textContent.trim();
    }

    // Strategy 2: Closest <label> ancestor
    const parentLabel = el.closest('label');
    if (parentLabel) return parentLabel.textContent.trim();

    // Strategy 3: aria-label or aria-labelledby
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    if (el.getAttribute('aria-labelledby')) {
      const labelEl = document.getElementById(el.getAttribute('aria-labelledby'));
      if (labelEl) return labelEl.textContent.trim();
    }

    // Strategy 4: placeholder
    if (el.placeholder) return el.placeholder;

    // Strategy 5: Previous sibling label/text
    let prev = el.previousElementSibling;
    if (prev && (prev.tagName === 'LABEL' || prev.tagName === 'SPAN' || prev.tagName === 'P' || prev.tagName === 'DIV')) {
      return prev.textContent.trim();
    }

    // Strategy 6: Parent's first text content
    const parent = el.parentElement;
    if (parent) {
      const textNodes = Array.from(parent.childNodes)
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent.trim())
        .filter(Boolean);
      if (textNodes.length > 0) return textNodes[0];

      // Check for label/span child in parent
      const labelChild = parent.querySelector('label, span.label, .field-label, .form-label');
      if (labelChild && labelChild !== el) return labelChild.textContent.trim();
    }

    // Strategy 7: name attribute as fallback
    if (el.name) return el.name.replace(/[_-]/g, ' ');

    // Strategy 8: title attribute
    if (el.title) return el.title;

    return '';
  }, element);
}

/**
 * Fill all text inputs on the page.
 * @param {object} page
 */
async function fillTextInputs(page) {
  const inputs = await page.$$('input[type="text"], input[type="email"], input[type="tel"], input[type="number"], input[type="url"], input:not([type])');

  for (const input of inputs) {
    try {
      // Check if visible and not already filled
      const { isVisible, currentValue, isDisabled, isReadonly, inputType } = await page.evaluate((el) => ({
        isVisible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
        currentValue: el.value,
        isDisabled: el.disabled,
        isReadonly: el.readOnly,
        inputType: el.type || 'text',
      }), input);

      if (!isVisible || currentValue || isDisabled || isReadonly) continue;

      const label = await getFieldLabel(page, input);
      if (!label) continue;

      const answer = answerQuestion(label);
      if (!answer || answer === 'N/A') continue;

      // Clear and type
      await input.click({ clickCount: 3 });
      await randomDelay(100, 300);
      await input.type(answer, { delay: Math.floor(Math.random() * 50) + 20 });
      await randomDelay(200, 500);

      logger.info(`  📝 Filled "${label}" → "${answer.substring(0, 50)}${answer.length > 50 ? '...' : ''}"`);
    } catch (err) {
      // Skip problematic fields
    }
  }
}

/**
 * Fill all textarea fields on the page.
 * @param {object} page
 */
async function fillTextareas(page) {
  const textareas = await page.$$('textarea');

  for (const textarea of textareas) {
    try {
      const { isVisible, currentValue, isDisabled } = await page.evaluate((el) => ({
        isVisible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
        currentValue: el.value,
        isDisabled: el.disabled,
      }), textarea);

      if (!isVisible || currentValue || isDisabled) continue;

      const label = await getFieldLabel(page, textarea);
      if (!label) continue;

      const answer = answerQuestion(label);
      if (!answer || answer === 'N/A') {
        // For textareas, use the summary as fallback
        await textarea.type(CV.summary, { delay: Math.floor(Math.random() * 30) + 10 });
      } else {
        await textarea.type(answer, { delay: Math.floor(Math.random() * 30) + 10 });
      }
      await randomDelay(300, 600);

      logger.info(`  📝 Filled textarea "${label}"`);
    } catch (err) {
      // Skip
    }
  }
}

/**
 * Handle all select/dropdown fields on the page.
 * @param {object} page
 */
async function fillSelects(page) {
  const selects = await page.$$('select');

  for (const select of selects) {
    try {
      const { isVisible, selectedValue, isDisabled, options } = await page.evaluate((el) => ({
        isVisible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
        selectedValue: el.value,
        isDisabled: el.disabled,
        options: Array.from(el.options).map((o) => ({ value: o.value, text: o.text.trim() })),
      }), select);

      if (!isVisible || isDisabled) continue;

      // Skip if already has a non-default selection
      if (selectedValue && options.length > 0 && selectedValue !== options[0].value) continue;

      const label = await getFieldLabel(page, select);
      const optionTexts = options.map((o) => o.text);

      const bestIdx = pickBestOption(label, optionTexts);
      if (bestIdx >= 0 && bestIdx < options.length) {
        await select.select(options[bestIdx].value);
        await randomDelay(200, 500);
        logger.info(`  📝 Selected "${label}" → "${options[bestIdx].text}"`);
      }
    } catch (err) {
      // Skip
    }
  }
}

/**
 * Handle radio button groups on the page.
 * @param {object} page
 */
async function fillRadioButtons(page) {
  // Group radio buttons by name
  const radioGroups = await page.evaluate(() => {
    const radios = document.querySelectorAll('input[type="radio"]');
    const groups = {};

    radios.forEach((radio) => {
      const name = radio.name;
      if (!name) return;
      if (!groups[name]) groups[name] = [];

      // Get label text for this option
      let labelText = '';
      const label = radio.closest('label') || document.querySelector(`label[for="${radio.id}"]`);
      if (label) labelText = label.textContent.trim();

      // Get the question text (usually a parent element)
      let questionText = '';
      const fieldset = radio.closest('fieldset');
      if (fieldset) {
        const legend = fieldset.querySelector('legend');
        if (legend) questionText = legend.textContent.trim();
      }
      if (!questionText) {
        const container = radio.closest('.field, .form-group, .question, [class*="field"], [class*="question"]');
        if (container) {
          const qLabel = container.querySelector('label:not(:has(input)), .question-text, .field-label, p, h3, h4, span.label');
          if (qLabel) questionText = qLabel.textContent.trim();
        }
      }

      groups[name].push({
        id: radio.id,
        value: radio.value,
        label: labelText,
        question: questionText,
        checked: radio.checked,
        visible: !!(radio.offsetWidth || radio.offsetHeight || radio.getClientRects().length),
      });
    });

    return groups;
  });

  for (const [name, options] of Object.entries(radioGroups)) {
    // Skip if already answered
    if (options.some((o) => o.checked)) continue;

    const questionText = options[0]?.question || name;
    const optionLabels = options.map((o) => o.label);

    const bestIdx = pickBestOption(questionText, optionLabels);
    if (bestIdx >= 0 && bestIdx < options.length) {
      const optionToClick = options[bestIdx];
      if (optionToClick.id) {
        await page.click(`#${CSS.escape(optionToClick.id)}`);
      } else {
        // Click by value
        await page.click(`input[type="radio"][name="${name}"][value="${optionToClick.value}"]`);
      }
      await randomDelay(200, 500);
      logger.info(`  📝 Radio "${questionText}" → "${optionToClick.label}"`);
    }
  }
}

/**
 * Handle checkboxes (terms, agreements, etc.)
 * @param {object} page
 */
async function fillCheckboxes(page) {
  const checkboxes = await page.$$('input[type="checkbox"]');

  for (const checkbox of checkboxes) {
    try {
      const { isVisible, isChecked, isDisabled, labelText } = await page.evaluate((el) => {
        const label = el.closest('label') || document.querySelector(`label[for="${el.id}"]`);
        return {
          isVisible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
          isChecked: el.checked,
          isDisabled: el.disabled,
          labelText: label ? label.textContent.trim().toLowerCase() : '',
        };
      }, checkbox);

      if (!isVisible || isChecked || isDisabled) continue;

      // Check agreement/terms/consent checkboxes
      if (/agree|accept|consent|terms|confirm|acknowledge|certif|privacy|i\s*have\s*read/i.test(labelText)) {
        await checkbox.click();
        await randomDelay(200, 400);
        logger.info(`  ☑️ Checked: "${labelText.substring(0, 50)}..."`);
      }
    } catch (err) {
      // Skip
    }
  }
}

/**
 * Handle file upload fields (resume).
 * @param {object} page
 * @param {string} resumePath - Path to resume PDF
 */
async function uploadResume(page, resumePath) {
  if (!resumePath) return;

  const fileInputs = await page.$$('input[type="file"]');
  for (const fileInput of fileInputs) {
    try {
      const { isVisible, accept } = await page.evaluate((el) => ({
        isVisible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
        accept: el.accept || '',
      }), fileInput);

      // Upload to file inputs (visible or hidden — some are hidden behind buttons)
      try {
        await fileInput.uploadFile(resumePath);
        await randomDelay(2000, 3000);
        logger.info(`  📄 Resume uploaded`);
        break; // Only upload once
      } catch (err) {
        logger.warn(`  ⚠️ Resume upload failed:`, err.message);
      }
    } catch (err) {
      // Skip
    }
  }
}

/**
 * Fill ALL form fields on the current page.
 * This is the main entry point — call this on any application page.
 *
 * @param {object} page - Puppeteer page
 * @param {string} [resumePath] - Path to resume PDF
 */
async function fillAllFormFields(page, resumePath) {
  logger.info('  🔄 Scanning form fields...');

  await fillTextInputs(page);
  await fillSelects(page);
  await fillRadioButtons(page);
  await fillCheckboxes(page);
  await fillTextareas(page);
  if (resumePath) {
    await uploadResume(page, resumePath);
  }

  logger.info('  ✅ Form fields filled');
}

/**
 * Handle a multi-step application form.
 * Keeps filling fields and clicking Next/Continue/Submit until done.
 *
 * @param {object} page - Puppeteer page
 * @param {string} [resumePath] - Path to resume PDF
 * @param {number} [maxSteps=20] - Max steps to prevent infinite loops
 * @returns {boolean} Whether the form was successfully submitted
 */
async function handleMultiStepForm(page, resumePath, maxSteps = 20) {
  let submitted = false;
  let step = 0;

  while (step < maxSteps) {
    step++;
    logger.info(`  📋 Form step ${step}...`);
    await randomDelay(1500, 3000);

    // Fill all fields on current step
    await fillAllFormFields(page, resumePath);
    await randomDelay(1000, 2000);

    // Look for Submit button first (highest priority)
    const submitBtn = await findButton(page, [
      'submit application', 'submit', 'apply', 'apply now',
      'send application', 'complete application', 'finish',
    ]);

    if (submitBtn) {
      const btnText = await page.evaluate((el) => el.textContent.trim(), submitBtn);
      // Make sure it's truly a submit (not just an "Apply" that opens a form)
      logger.info(`  🚀 Clicking submit: "${btnText}"`);
      await submitBtn.click();
      await randomDelay(3000, 5000);
      submitted = true;
      break;
    }

    // Look for Next/Continue button
    const nextBtn = await findButton(page, [
      'next', 'continue', 'proceed', 'save and continue',
      'save & continue', 'forward', 'review',
    ]);

    if (nextBtn) {
      const btnText = await page.evaluate((el) => el.textContent.trim(), nextBtn);
      logger.info(`  ➡️ Clicking next: "${btnText}"`);
      await nextBtn.click();
      await randomDelay(2000, 4000);
      continue;
    }

    // No actionable button found — might be stuck or done
    logger.warn('  ⚠️ No next/submit button found — stopping');
    break;
  }

  return submitted;
}

/**
 * Find a button matching any of the given text patterns.
 * @param {object} page
 * @param {string[]} textPatterns
 * @returns {object|null} Element handle or null
 */
async function findButton(page, textPatterns) {
  for (const text of textPatterns) {
    try {
      // Try button elements
      const buttons = await page.$$('button, input[type="submit"], a[role="button"], [role="button"]');
      for (const btn of buttons) {
        const { btnText, isVisible, isDisabled } = await page.evaluate((el) => ({
          btnText: (el.textContent || el.value || el.getAttribute('aria-label') || '').trim().toLowerCase(),
          isVisible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
          isDisabled: el.disabled || el.getAttribute('aria-disabled') === 'true',
        }), btn);

        if (isVisible && !isDisabled && btnText.includes(text.toLowerCase())) {
          return btn;
        }
      }
    } catch (err) {
      // Skip
    }
  }
  return null;
}

/**
 * Detect if the current page is an external application form
 * (company career site, Greenhouse, Lever, Workday, etc.)
 * @param {object} page
 * @returns {string} Platform type: 'greenhouse', 'lever', 'workday', 'generic'
 */
async function detectFormPlatform(page) {
  const url = page.url().toLowerCase();

  if (url.includes('greenhouse.io') || url.includes('boards.greenhouse')) return 'greenhouse';
  if (url.includes('lever.co') || url.includes('jobs.lever')) return 'lever';
  if (url.includes('workday.com') || url.includes('myworkdayjobs')) return 'workday';
  if (url.includes('icims.com')) return 'icims';
  if (url.includes('taleo.net') || url.includes('oracle.com/talent')) return 'taleo';
  if (url.includes('smartrecruiters.com')) return 'smartrecruiters';
  if (url.includes('bamboohr.com')) return 'bamboohr';
  if (url.includes('ashbyhq.com')) return 'ashby';
  if (url.includes('recruitee.com')) return 'recruitee';

  return 'generic';
}

module.exports = {
  fillAllFormFields,
  handleMultiStepForm,
  fillTextInputs,
  fillTextareas,
  fillSelects,
  fillRadioButtons,
  fillCheckboxes,
  uploadResume,
  findButton,
  detectFormPlatform,
  getFieldLabel,
};
