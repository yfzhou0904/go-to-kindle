// Settings shared across the user's browsers via chrome.storage.sync.
const DEFAULTS = { kindleEmail: "", excludeImages: false, keepHistory: true };

export async function getSettings() {
  return { ...DEFAULTS, ...(await chrome.storage.sync.get(Object.keys(DEFAULTS))) };
}

export function saveSettings(values) {
  return chrome.storage.sync.set(values);
}

export function isKindleAddress(email) {
  return /^[^@\s]+@(free\.)?kindle\.com$/i.test(email.trim());
}

export function setupPrompt(gmail, kindle) {
  if (isKindleAddress(kindle)) return gmail ? "" : "Connect Gmail.";
  return gmail ? "Add your Kindle address." : "Connect Gmail and add your Kindle address.";
}
