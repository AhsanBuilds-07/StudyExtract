import { applyTheme, loadSettings, saveSettings } from '../core/settings.js';

const openWorkspaceBtn = document.getElementById('openWorkspaceBtn');
const importTabPdfBtn = document.getElementById('importTabPdfBtn');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const themeIconSun = document.getElementById('themeIconSun');
const themeIconMoon = document.getElementById('themeIconMoon');
const tabStatusBadge = document.getElementById('tabStatusBadge');
const tabStatusHeading = document.getElementById('tabStatusHeading');
const tabStatusDesc = document.getElementById('tabStatusDesc');

let currentTheme = 'light';
let detectedPdfTab = null;

function updateThemeIcons(theme) {
  const isDark = theme === 'dark';
  themeIconSun.hidden = !isDark;
  themeIconMoon.hidden = isDark;
}

function looksLikePdfUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.toLowerCase();
    return pathname.endsWith('.pdf') || parsed.searchParams.get('format') === 'pdf';
  } catch {
    return false;
  }
}

function isAllowedFileAccess() {
  return new Promise((resolve) => {
    if (!chrome.extension?.isAllowedFileSchemeAccess) {
      resolve(false);
      return;
    }
    chrome.extension.isAllowedFileSchemeAccess((allowed) => resolve(Boolean(allowed)));
  });
}

async function inspectActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return;

    const url = tab.url;
    if (url.startsWith('chrome://') || url.startsWith('chrome-extension://')) {
      return;
    }

    if (url.startsWith('file://') && looksLikePdfUrl(url)) {
      const fileAccessAllowed = await isAllowedFileAccess();
      if (fileAccessAllowed) {
        detectedPdfTab = { url, title: tab.title || 'Local PDF' };
        tabStatusBadge.textContent = 'Local File PDF Detected';
        tabStatusHeading.textContent = 'Open tab PDF in workspace';
        tabStatusDesc.textContent =
          'Chrome built-in PDF viewer tabs cannot be read directly via page scripts. You can import this file into the workspace or upload it locally.';
        importTabPdfBtn.hidden = false;
      } else {
        tabStatusBadge.textContent = 'Local File Restricted';
        tabStatusBadge.classList.add('badge--warn');
        tabStatusHeading.textContent = 'Local PDF detected in tab';
        tabStatusDesc.textContent =
          'For your security, Chrome blocks extensions from reading file:// PDFs unless enabled in extension settings. Open the workspace to drag and drop this PDF directly.';
      }
      return;
    }

    if ((url.startsWith('https://') || url.startsWith('http://')) && looksLikePdfUrl(url)) {
      detectedPdfTab = { url, title: tab.title || 'Web PDF' };
      tabStatusBadge.textContent = 'PDF Tab Detected';
      tabStatusHeading.textContent = 'Import accessible PDF';
      tabStatusDesc.textContent =
        'Chrome’s built-in PDF viewer isolates PDF content. StudyExtract can attempt to fetch this URL locally if permitted, or you can upload the saved PDF in the workspace.';
      importTabPdfBtn.hidden = false;
    }
  } catch (err) {
    console.warn('[StudyExtract] Active tab inspection skipped:', err);
  }
}

async function openWorkspace(pendingImport = null) {
  try {
    await chrome.runtime.sendMessage({
      type: 'OPEN_WORKSPACE',
      pendingImport,
    });
    window.close();
  } catch (err) {
    console.error('[StudyExtract] Failed to open workspace:', err);
    const workspaceUrl = chrome.runtime.getURL('src/workspace/workspace.html');
    await chrome.tabs.create({ url: workspaceUrl });
    window.close();
  }
}

async function init() {
  const settings = await loadSettings();
  currentTheme = applyTheme(settings.theme);
  updateThemeIcons(currentTheme);

  themeToggleBtn.addEventListener('click', async () => {
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    currentTheme = applyTheme(nextTheme);
    updateThemeIcons(currentTheme);
    await saveSettings({ theme: currentTheme });
  });

  openWorkspaceBtn.addEventListener('click', () => openWorkspace(null));
  importTabPdfBtn.addEventListener('click', () => openWorkspace(detectedPdfTab));

  await inspectActiveTab();
}

init();
