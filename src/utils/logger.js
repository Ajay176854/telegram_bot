/**
 * Logger — simple console logger with IST timestamps.
 */

function timestamp() {
  return new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

const logger = {
  info: (...args) => console.log(`[${timestamp()}] ℹ️ `, ...args),
  warn: (...args) => console.warn(`[${timestamp()}] ⚠️ `, ...args),
  error: (...args) => console.error(`[${timestamp()}] ❌ `, ...args),
  success: (...args) => console.log(`[${timestamp()}] ✅ `, ...args),
};

module.exports = logger;
