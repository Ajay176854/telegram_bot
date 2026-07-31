/**
 * Application Store — tracks all job applications submitted
 * by the automation. Stores them in a local JSON file with
 * deduplication, stats, and query support.
 */
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const config = require('../config');
const logger = require('../utils/logger');

const APPLICATIONS_FILE = path.join(config.DATA_DIR, 'applications.json');

/**
 * Ensure the data directory and applications file exist.
 */
function ensureFile() {
  if (!fs.existsSync(config.DATA_DIR)) {
    fs.mkdirSync(config.DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(APPLICATIONS_FILE)) {
    fs.writeFileSync(APPLICATIONS_FILE, '[]', 'utf-8');
  }
}

/**
 * Save a new application record.
 * @param {object} data
 * @param {string} data.jobTitle
 * @param {string} data.company
 * @param {string} data.platform - 'indeed' | 'linkedin' | 'naukri'
 * @param {string} data.jobUrl
 * @param {string} data.location
 * @param {string} data.status - 'applied' | 'skipped' | 'failed'
 * @param {string} [data.errorReason] - Reason if failed/skipped
 * @returns {object} The saved application record
 */
function saveApplication(data) {
  ensureFile();

  const application = {
    id: uuidv4(),
    timestamp: new Date().toISOString(),
    jobTitle: data.jobTitle || 'Unknown',
    company: data.company || 'Unknown',
    platform: data.platform,
    jobUrl: data.jobUrl || '',
    location: data.location || '',
    status: data.status || 'applied',
    errorReason: data.errorReason || null,
  };

  try {
    const existing = JSON.parse(fs.readFileSync(APPLICATIONS_FILE, 'utf-8'));
    existing.push(application);
    fs.writeFileSync(APPLICATIONS_FILE, JSON.stringify(existing, null, 2), 'utf-8');
    logger.success(`Application tracked: ${application.jobTitle} @ ${application.company} [${application.platform}]`);
  } catch (err) {
    logger.error('Failed to save application:', err.message);
  }

  return application;
}

/**
 * Get all applications.
 * @returns {Array}
 */
function getAllApplications() {
  ensureFile();
  try {
    return JSON.parse(fs.readFileSync(APPLICATIONS_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

/**
 * Check if a job URL has already been applied to (deduplication).
 * @param {string} jobUrl
 * @returns {boolean}
 */
function isAlreadyApplied(jobUrl) {
  if (!jobUrl) return false;
  const apps = getAllApplications();
  return apps.some(
    (a) => a.jobUrl === jobUrl && a.status === 'applied'
  );
}

/**
 * Get applications filtered by platform.
 * @param {string} platform - 'indeed' | 'linkedin' | 'naukri'
 * @returns {Array}
 */
function getByPlatform(platform) {
  return getAllApplications().filter((a) => a.platform === platform);
}

/**
 * Get application statistics.
 * @returns {object}
 */
function getStats() {
  const apps = getAllApplications();
  const today = new Date().toISOString().split('T')[0];

  const stats = {
    total: apps.length,
    applied: apps.filter((a) => a.status === 'applied').length,
    skipped: apps.filter((a) => a.status === 'skipped').length,
    failed: apps.filter((a) => a.status === 'failed').length,
    byPlatform: {
      indeed: apps.filter((a) => a.platform === 'indeed' && a.status === 'applied').length,
      linkedin: apps.filter((a) => a.platform === 'linkedin' && a.status === 'applied').length,
      naukri: apps.filter((a) => a.platform === 'naukri' && a.status === 'applied').length,
    },
    today: apps.filter((a) => a.timestamp.startsWith(today) && a.status === 'applied').length,
  };

  return stats;
}

/**
 * Get the most recent N applications.
 * @param {number} count
 * @returns {Array}
 */
function getRecent(count = 10) {
  const apps = getAllApplications();
  return apps.slice(-count).reverse();
}

/**
 * Export all applications as a CSV string / file.
 * @returns {string} Filepath of generated CSV
 */
function exportToCSV() {
  const apps = getAllApplications();
  const csvPath = path.join(config.DATA_DIR, `applications_export_${Date.now()}.csv`);
  
  const headers = ['ID', 'Timestamp', 'Job Title', 'Company', 'Platform', 'Location', 'Status', 'Job URL', 'Error Reason'];
  const rows = [headers.join(',')];

  for (const app of apps) {
    const row = [
      `"${app.id || ''}"`,
      `"${app.timestamp || ''}"`,
      `"${(app.jobTitle || '').replace(/"/g, '""')}"`,
      `"${(app.company || '').replace(/"/g, '""')}"`,
      `"${app.platform || ''}"`,
      `"${(app.location || '').replace(/"/g, '""')}"`,
      `"${app.status || ''}"`,
      `"${app.jobUrl || ''}"`,
      `"${(app.errorReason || '').replace(/"/g, '""')}"`,
    ];
    rows.push(row.join(','));
  }

  fs.writeFileSync(csvPath, rows.join('\n'), 'utf-8');
  return csvPath;
}

module.exports = {
  saveApplication,
  getAllApplications,
  isAlreadyApplied,
  getByPlatform,
  getStats,
  getRecent,
  exportToCSV,
};

