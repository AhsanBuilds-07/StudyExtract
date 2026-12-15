/**
 * StudyExtract Settings Manager
 *
 * Persists only non-sensitive UI preferences in chrome.storage.local.
 * Never stores PDF bytes or extracted study document content.
 */

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'light',
  preserveParagraphs: true,
  includePageHeaders: true,
  ocrLanguage: 'eng',
  confirmOcrBeforeRun: true,
});

const STORAGE_KEY = 'studyextract_settings';

/**
 * Applies the selected theme ('light' | 'dark') to the document root.
 * @param {'light'|'dark'} theme
 */
export function applyTheme(theme) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', normalized);
  return normalized;
}

/**
 * Loads user settings merged with defaults.
 * Falls back gracefully if chrome.storage is unavailable (e.g. unit tests).
 */
export async function loadSettings() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const result = await chrome.storage.local.get(STORAGE_KEY);
      return { ...DEFAULT_SETTINGS, ...(result?.[STORAGE_KEY] || {}) };
    }
  } catch (err) {
    console.warn('[StudyExtract] Failed to load settings:', err);
  }
  return { ...DEFAULT_SETTINGS };
}

/**
 * Saves partial settings updates to chrome.storage.local.
 * @param {Partial<typeof DEFAULT_SETTINGS>} partial
 */
export async function saveSettings(partial) {
  const current = await loadSettings();
  const updated = { ...current, ...partial };
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [STORAGE_KEY]: updated });
    }
  } catch (err) {
    console.warn('[StudyExtract] Failed to save settings:', err);
  }
  return updated;
}

/**
 * Subscribes to settings changes across popup and workspace windows.
 * @param {(settings: typeof DEFAULT_SETTINGS) => void} callback
 */
export function onSettingsChanged(callback) {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) {
    return () => {};
  }
  const listener = (changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY]) {
      callback({ ...DEFAULT_SETTINGS, ...(changes[STORAGE_KEY].newValue || {}) });
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
