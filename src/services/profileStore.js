/**
 * Profile Store — persists user profile to a local JSON file.
 * Stores name, email, phone, skills, experience, resume path, etc.
 */
const fs = require('fs');
const path = require('path');
const config = require('../config');
const logger = require('../utils/logger');

const PROFILE_FILE = path.join(config.DATA_DIR, 'profile.json');

/**
 * Ensure the data directory and profile file exist.
 */
function ensureFile() {
  if (!fs.existsSync(config.DATA_DIR)) {
    fs.mkdirSync(config.DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PROFILE_FILE)) {
    fs.writeFileSync(PROFILE_FILE, '{}', 'utf-8');
  }
}

/**
 * Save the user profile.
 * @param {object} profileData
 * @param {string} profileData.fullName
 * @param {string} profileData.email
 * @param {string} profileData.phone
 * @param {string[]} profileData.skills
 * @param {number} profileData.experience - Years of experience
 * @param {string[]} profileData.jobTitles - Preferred job titles
 * @param {string[]} profileData.locations - Preferred locations
 * @param {string} profileData.resumePath - Path to resume PDF
 * @param {string} profileData.coverLetter - Cover letter template
 * @returns {object} The saved profile
 */
function saveProfile(profileData) {
  ensureFile();

  const profile = {
    ...profileData,
    updatedAt: new Date().toISOString(),
  };

  try {
    fs.writeFileSync(PROFILE_FILE, JSON.stringify(profile, null, 2), 'utf-8');
    logger.success(`Profile saved for: ${profile.fullName}`);
  } catch (err) {
    logger.error('Failed to save profile:', err.message);
  }

  return profile;
}

/**
 * Get the saved user profile.
 * @returns {object|null} The profile object, or null if not set up
 */
function getProfile() {
  ensureFile();
  try {
    const data = JSON.parse(fs.readFileSync(PROFILE_FILE, 'utf-8'));
    if (!data.fullName) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Update specific fields on the profile.
 * @param {object} updates - Key-value pairs to update
 * @returns {object} The updated profile
 */
function updateProfile(updates) {
  const current = getProfile() || {};
  const updated = { ...current, ...updates, updatedAt: new Date().toISOString() };
  ensureFile();
  fs.writeFileSync(PROFILE_FILE, JSON.stringify(updated, null, 2), 'utf-8');
  logger.success('Profile updated');
  return updated;
}

/**
 * Check if a profile is complete enough for automation.
 * @returns {{ valid: boolean, missing: string[] }}
 */
function validateProfile() {
  const profile = getProfile();
  const missing = [];

  if (!profile) return { valid: false, missing: ['entire profile'] };

  if (!profile.fullName) missing.push('Full Name');
  if (!profile.email) missing.push('Email');
  if (!profile.phone) missing.push('Phone');
  if (!profile.skills || profile.skills.length === 0) missing.push('Skills');
  if (!profile.resumePath) missing.push('Resume');

  return { valid: missing.length === 0, missing };
}

module.exports = { saveProfile, getProfile, updateProfile, validateProfile };
