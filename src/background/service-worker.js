/**
 * StudyExtract Background Service Worker (Manifest V3)
 *
 * Manages extension lifecycle, default settings initialization,
 * and opening/focusing the dedicated StudyExtract workspace tab.
 */

const WORKSPACE_PATH = 'src/workspace/workspace.html';

const DEFAULT_SETTINGS = {
  theme: 'light',
  preserveParagraphs: true,
  includePageHeaders: true,
  ocrLanguage: 'eng',
  confirmOcrBeforeRun: true,
};

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const existing = await chrome.storage.local.get('studyextract_settings');
    if (!existing.studyextract_settings) {
      await chrome.storage.local.set({ studyextract_settings: DEFAULT_SETTINGS });
    }
  } catch (err) {
    console.warn('[StudyExtract] Failed to initialize default settings:', err);
  }
});

/**
 * Opens the StudyExtract workspace in a dedicated tab, or focuses an existing
 * workspace tab if one is already open.
 */
async function openOrFocusWorkspace(pendingImport = null) {
  const workspaceUrl = chrome.runtime.getURL(WORKSPACE_PATH);

  if (pendingImport && pendingImport.url) {
    try {
      await chrome.storage.session.set({
        pendingTabImport: {
          url: pendingImport.url,
          title: pendingImport.title || '',
          timestamp: Date.now(),
        },
      });
    } catch (err) {
      console.warn('[StudyExtract] Could not store session handoff:', err);
    }
  }

  const tabs = await chrome.tabs.query({ url: `${workspaceUrl}*` });
  if (tabs.length > 0) {
    const targetTab = tabs[0];
    await chrome.tabs.update(targetTab.id, { active: true });
    if (typeof targetTab.windowId === 'number') {
      await chrome.windows.update(targetTab.windowId, { focused: true });
    }
    if (pendingImport && pendingImport.url) {
      try {
        await chrome.tabs.sendMessage(targetTab.id, {
          type: 'CHECK_PENDING_IMPORT',
        });
      } catch {
        // Workspace may still be initializing; it checks session storage on load.
      }
    }
    return { tabId: targetTab.id, reused: true };
  }

  const created = await chrome.tabs.create({ url: workspaceUrl });
  return { tabId: created.id, reused: false };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return false;
  }

  if (message.type === 'OPEN_WORKSPACE') {
    openOrFocusWorkspace(message.pendingImport || null)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  return false;
});
