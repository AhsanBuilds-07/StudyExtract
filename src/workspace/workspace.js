import { applyTheme, loadSettings, onSettingsChanged, saveSettings } from '../core/settings.js';
import { NotificationManager } from '../core/notifications.js';
import { toUserFriendlyMessage } from '../core/errors.js';
import { PdfEngine } from '../core/pdf-engine.js';
import { computeTextStats, extractPageText } from '../core/text-extractor.js';
import { OcrLanguageRegistry } from '../core/ocr-languages.js';
import { OcrEngine } from '../core/ocr-engine.js';
import {
  buildCombinedText,
  buildMarkdownText,
  copyTextToClipboard,
  downloadMarkdownFile,
  downloadTextFile,
} from '../core/exporter.js';
import { appendHighlightedText } from '../core/search.js';

// Core Services
const pdfEngine = new PdfEngine();
const languageRegistry = new OcrLanguageRegistry();
const ocrEngine = new OcrEngine(languageRegistry);
const notifications = new NotificationManager(document.getElementById('toastContainer'));

// DOM Elements
const els = {
  importView: document.getElementById('importView'),
  workspaceView: document.getElementById('workspaceView'),
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  chooseFileBtn: document.getElementById('chooseFileBtn'),
  customLangInput: document.getElementById('customLangInput'),

  tabImportNotice: document.getElementById('tabImportNotice'),
  tabImportTitle: document.getElementById('tabImportTitle'),
  tabImportMessage: document.getElementById('tabImportMessage'),
  dismissTabNoticeBtn: document.getElementById('dismissTabNoticeBtn'),

  docMetaPill: document.getElementById('docMetaPill'),
  docFileName: document.getElementById('docFileName'),
  docPageCountBadge: document.getElementById('docPageCountBadge'),
  docPermissionBadge: document.getElementById('docPermissionBadge'),
  replacePdfBtn: document.getElementById('replacePdfBtn'),
  removePdfBtn: document.getElementById('removePdfBtn'),

  themeToggleBtn: document.getElementById('themeToggleBtn'),
  themeIconSun: document.getElementById('themeIconSun'),
  themeIconMoon: document.getElementById('themeIconMoon'),
  openShortcutsBtn: document.getElementById('openShortcutsBtn'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),

  prevPageBtn: document.getElementById('prevPageBtn'),
  nextPageBtn: document.getElementById('nextPageBtn'),
  pageNumberInput: document.getElementById('pageNumberInput'),
  totalPagesLabel: document.getElementById('totalPagesLabel'),
  zoomOutBtn: document.getElementById('zoomOutBtn'),
  zoomInBtn: document.getElementById('zoomInBtn'),
  zoomLevelLabel: document.getElementById('zoomLevelLabel'),
  currentPageStatusBadge: document.getElementById('currentPageStatusBadge'),
  pageSelectionSummary: document.getElementById('pageSelectionSummary'),
  pdfCanvas: document.getElementById('pdfCanvas'),
  canvasSpinner: document.getElementById('canvasSpinner'),

  pageList: document.getElementById('pageList'),
  selectAllPagesBtn: document.getElementById('selectAllPagesBtn'),
  selectScannedPagesBtn: document.getElementById('selectScannedPagesBtn'),
  clearPageSelectionBtn: document.getElementById('clearPageSelectionBtn'),

  viewCurrentPageBtn: document.getElementById('viewCurrentPageBtn'),
  viewAllPagesBtn: document.getElementById('viewAllPagesBtn'),
  extractCurrentBtn: document.getElementById('extractCurrentBtn'),
  extractSelectedBtn: document.getElementById('extractSelectedBtn'),
  extractAllBtn: document.getElementById('extractAllBtn'),

  searchInput: document.getElementById('searchInput'),
  searchMatchCount: document.getElementById('searchMatchCount'),
  prevMatchBtn: document.getElementById('prevMatchBtn'),
  nextMatchBtn: document.getElementById('nextMatchBtn'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),

  ocrControlsBar: document.getElementById('ocrControlsBar'),
  ocrLanguageSelect: document.getElementById('ocrLanguageSelect'),
  loadCustomLangBtn: document.getElementById('loadCustomLangBtn'),
  ocrCurrentBtn: document.getElementById('ocrCurrentBtn'),
  ocrSelectedBtn: document.getElementById('ocrSelectedBtn'),
  ocrProgressPanel: document.getElementById('ocrProgressPanel'),
  ocrProgressLabel: document.getElementById('ocrProgressLabel'),
  ocrProgressPercent: document.getElementById('ocrProgressPercent'),
  ocrProgressBar: document.getElementById('ocrProgressBar'),
  ocrProgressFill: document.getElementById('ocrProgressFill'),
  cancelOcrBtn: document.getElementById('cancelOcrBtn'),

  restrictedBanner: document.getElementById('restrictedBanner'),
  noTextBanner: document.getElementById('noTextBanner'),
  noTextPageLabel: document.getElementById('noTextPageLabel'),
  bannerRunOcrBtn: document.getElementById('bannerRunOcrBtn'),

  extractedTextEmpty: document.getElementById('extractedTextEmpty'),
  extractedTextContent: document.getElementById('extractedTextContent'),

  copyPageBtn: document.getElementById('copyPageBtn'),
  copySelectionBtn: document.getElementById('copySelectionBtn'),
  copyAllBtn: document.getElementById('copyAllBtn'),
  textStatsLabel: document.getElementById('textStatsLabel'),
  exportMdBtn: document.getElementById('exportMdBtn'),
  exportTxtBtn: document.getElementById('exportTxtBtn'),

  // Modals
  passwordModal: document.getElementById('passwordModal'),
  passwordForm: document.getElementById('passwordForm'),
  pdfPasswordInput: document.getElementById('pdfPasswordInput'),
  passwordErrorMsg: document.getElementById('passwordErrorMsg'),
  closePasswordModalBtn: document.getElementById('closePasswordModalBtn'),
  cancelPasswordBtn: document.getElementById('cancelPasswordBtn'),

  ocrConfirmModal: document.getElementById('ocrConfirmModal'),
  ocrConfirmSummary: document.getElementById('ocrConfirmSummary'),
  ocrSkipSessionConfirm: document.getElementById('ocrSkipSessionConfirm'),
  closeOcrConfirmBtn: document.getElementById('closeOcrConfirmBtn'),
  cancelOcrConfirmBtn: document.getElementById('cancelOcrConfirmBtn'),
  proceedOcrConfirmBtn: document.getElementById('proceedOcrConfirmBtn'),

  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  settingThemeSelect: document.getElementById('settingThemeSelect'),
  settingPreserveParagraphs: document.getElementById('settingPreserveParagraphs'),
  settingIncludeHeaders: document.getElementById('settingIncludeHeaders'),
  settingConfirmOcr: document.getElementById('settingConfirmOcr'),
  clearSessionBtn: document.getElementById('clearSessionBtn'),

  shortcutsModal: document.getElementById('shortcutsModal'),
  closeShortcutsBtn: document.getElementById('closeShortcutsBtn'),
};

// Workspace State
const state = {
  settings: null,
  numPages: 0,
  currentPage: 1,
  zoomScale: 1.2,
  fileName: '',
  canExtract: true,
  pages: [],
  selectedPages: new Set(),
  viewMode: 'current', // 'current' | 'all'
  searchQuery: '',
  activeMatchIndex: 0,
  matchElements: [],
  isBusyExtracting: false,
  isBusyOcr: false,
  ocrSessionConfirmed: false,
  pendingBuffer: null,
  pendingFileName: '',
  pendingOcrPages: null,
};

const STATUS_LABELS = {
  idle: 'Not extracted yet',
  extracted: 'Text layer extracted',
  'no-text': 'No usable text layer (Scanned)',
  ocr: 'OCR complete',
  error: 'Extraction error',
};

function yieldToUi() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function syncThemeUi(theme) {
  const normalized = applyTheme(theme);
  const isDark = normalized === 'dark';
  els.themeIconSun.hidden = !isDark;
  els.themeIconMoon.hidden = isDark;
  els.settingThemeSelect.value = normalized;
}

function renderLanguageSelect() {
  const selected = state.settings?.ocrLanguage || 'eng';
  const langs = languageRegistry.listLanguages();
  els.ocrLanguageSelect.innerHTML = '';

  for (const lang of langs) {
    const opt = document.createElement('option');
    opt.value = lang.code;
    opt.textContent = lang.bundled
      ? `${lang.label} — Bundled`
      : lang.ready
        ? `${lang.label} — Loaded`
        : `${lang.label} — Load local file`;
    els.ocrLanguageSelect.appendChild(opt);
  }

  els.ocrLanguageSelect.value = selected;
  updateCustomLangButtonVisibility();
}

function updateCustomLangButtonVisibility() {
  const code = els.ocrLanguageSelect.value;
  const ready = languageRegistry.isReady(code);
  els.loadCustomLangBtn.hidden = code === 'eng' && ready;
}

function resetDocumentState() {
  state.numPages = 0;
  state.currentPage = 1;
  state.fileName = '';
  state.canExtract = true;
  state.pages = [];
  state.selectedPages.clear();
  state.searchQuery = '';
  state.activeMatchIndex = 0;
  state.matchElements = [];
  state.ocrSessionConfirmed = false;
  state.pendingBuffer = null;
  state.pendingFileName = '';
  state.pendingOcrPages = null;
  els.searchInput.value = '';
}

async function removeCurrentDocument(showToast = true) {
  if (state.isBusyOcr) {
    await ocrEngine.cancel();
    state.isBusyOcr = false;
  }
  state.isBusyExtracting = false;
  await pdfEngine.dispose();
  await ocrEngine.terminate();
  resetDocumentState();

  const ctx = els.pdfCanvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, els.pdfCanvas.width, els.pdfCanvas.height);
  }
  els.pdfCanvas.width = 0;
  els.pdfCanvas.height = 0;

  els.docMetaPill.hidden = true;
  els.workspaceView.hidden = true;
  els.importView.hidden = false;
  els.fileInput.value = '';

  if (showToast) {
    notifications.info('Document removed and temporary session memory cleared.');
  }
}

async function openPdfFile(file) {
  try {
    pdfEngine.validateFile(file);
    const buffer = await file.arrayBuffer();
    await loadPdfBuffer(buffer, file.name);
  } catch (err) {
    notifications.error(toUserFriendlyMessage(err));
  }
}

async function loadPdfBuffer(buffer, fileName, password = undefined) {
  try {
    const meta = await pdfEngine.loadFromBuffer(buffer, { fileName, password });
    state.pendingBuffer = null;
    state.pendingFileName = '';
    closePasswordModal();

    state.numPages = meta.numPages;
    state.currentPage = 1;
    state.fileName = meta.fileName;
    state.canExtract = meta.canExtract;
    state.ocrSessionConfirmed = false;
    state.selectedPages = new Set([1]);
    state.pages = Array.from({ length: meta.numPages }, (_, i) => ({
      pageNumber: i + 1,
      status: 'idle',
      text: '',
      error: null,
    }));

    // Update UI headers
    els.docFileName.textContent = meta.fileName;
    els.docFileName.title = meta.fileName;
    els.docPageCountBadge.textContent = `${meta.numPages} ${meta.numPages === 1 ? 'page' : 'pages'}`;
    els.docPermissionBadge.textContent = meta.canExtract ? 'Extraction Permitted' : 'Restricted by Document';
    els.docPermissionBadge.className = meta.canExtract
      ? 'pill-badge pill-badge--ok'
      : 'pill-badge pill-badge--restricted';

    els.docMetaPill.hidden = false;
    els.importView.hidden = true;
    els.workspaceView.hidden = false;
    els.tabImportNotice.hidden = true;

    els.totalPagesLabel.textContent = `/ ${meta.numPages}`;
    els.pageNumberInput.max = String(meta.numPages);

    if (meta.isLargeFile) {
      notifications.warning(
        'Large PDF detected. StudyExtract recommends extracting or running OCR in smaller page batches for best performance.'
      );
    }

    if (!meta.canExtract) {
      notifications.warning(
        'This PDF restricts content extraction in its document permissions. Text extraction and OCR are disabled.'
      );
    } else {
      notifications.success(`Loaded "${meta.fileName}" (${meta.numPages} pages).`);
    }

    buildPageSelector();
    updateAllControls();
    await renderCurrentPage();

    // Automatically inspect page 1 text layer if permitted (never auto-runs OCR!)
    if (meta.canExtract) {
      await extractPages([1], { silentToast: true });
    }
  } catch (err) {
    if (err?.code === 'NEED_PASSWORD' || err?.code === 'INCORRECT_PASSWORD') {
      state.pendingBuffer = buffer;
      state.pendingFileName = fileName;
      openPasswordModal(err.code === 'INCORRECT_PASSWORD' ? err.userMessage : '');
      return;
    }
    state.pendingBuffer = null;
    state.pendingFileName = '';
    notifications.error(toUserFriendlyMessage(err));
  }
}

function openPasswordModal(errorMessage = '') {
  els.pdfPasswordInput.value = '';
  if (errorMessage) {
    els.passwordErrorMsg.textContent = errorMessage;
    els.passwordErrorMsg.hidden = false;
  } else {
    els.passwordErrorMsg.hidden = true;
  }
  els.passwordModal.hidden = false;
  els.pdfPasswordInput.focus();
}

function closePasswordModal() {
  els.passwordModal.hidden = true;
  els.pdfPasswordInput.value = '';
  els.passwordErrorMsg.hidden = true;
}

async function renderCurrentPage() {
  if (!pdfEngine.pdfDoc) return;
  els.canvasSpinner.hidden = false;
  try {
    await pdfEngine.renderPageToCanvas(state.currentPage, els.pdfCanvas, state.zoomScale);
  } catch (err) {
    notifications.error(toUserFriendlyMessage(err));
  } finally {
    els.canvasSpinner.hidden = true;
  }
}

async function goToPage(pageNumber) {
  if (!state.numPages) return;
  const clamped = Math.max(1, Math.min(state.numPages, Math.floor(Number(pageNumber) || 1)));
  state.currentPage = clamped;
  updateAllControls();
  await renderCurrentPage();
}

function buildPageSelector() {
  els.pageList.innerHTML = '';
  for (const page of state.pages) {
    const item = document.createElement('div');
    item.className = 'page-item';
    item.setAttribute('role', 'listitem');
    item.dataset.page = String(page.pageNumber);

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = state.selectedPages.has(page.pageNumber);
    checkbox.setAttribute('aria-label', `Select page ${page.pageNumber}`);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) {
        state.selectedPages.add(page.pageNumber);
      } else {
        state.selectedPages.delete(page.pageNumber);
      }
      updateSelectionSummary();
      updateActionButtons();
    });

    const dot = document.createElement('span');
    dot.className = 'page-dot';
    dot.dataset.dotPage = String(page.pageNumber);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'page-item-btn';
    btn.textContent = `P${page.pageNumber}`;
    btn.title = `Go to page ${page.pageNumber}`;
    btn.addEventListener('click', () => goToPage(page.pageNumber));

    item.append(checkbox, dot, btn);
    els.pageList.appendChild(item);
  }
  syncPageSelectorStyles();
}

function syncPageSelectorStyles() {
  const items = els.pageList.querySelectorAll('.page-item');
  for (const item of items) {
    const pNum = Number(item.dataset.page);
    const pageData = state.pages[pNum - 1];
    item.classList.toggle('is-current', pNum === state.currentPage);

    const cb = item.querySelector('input[type="checkbox"]');
    if (cb) cb.checked = state.selectedPages.has(pNum);

    const dot = item.querySelector('.page-dot');
    if (dot && pageData) {
      dot.className = 'page-dot';
      if (pageData.status === 'extracted') dot.classList.add('page-dot--extracted');
      if (pageData.status === 'no-text') dot.classList.add('page-dot--no-text');
      if (pageData.status === 'ocr') dot.classList.add('page-dot--ocr');
      if (pageData.status === 'error') dot.classList.add('page-dot--error');
    }
  }
  updateSelectionSummary();
}

function updateSelectionSummary() {
  const count = state.selectedPages.size;
  els.pageSelectionSummary.textContent = `${count} ${count === 1 ? 'page' : 'pages'} selected`;
}

function updateCurrentPageStatusChip() {
  const pageData = state.pages[state.currentPage - 1];
  if (!pageData) return;

  const chip = els.currentPageStatusBadge;
  chip.className = 'status-chip';
  if (pageData.status === 'extracted') chip.classList.add('status-chip--extracted');
  else if (pageData.status === 'no-text') chip.classList.add('status-chip--no-text');
  else if (pageData.status === 'ocr') chip.classList.add('status-chip--ocr');
  else if (pageData.status === 'error') chip.classList.add('status-chip--error');
  else chip.classList.add('status-chip--idle');

  chip.textContent = `Page ${state.currentPage}: ${STATUS_LABELS[pageData.status] || 'Idle'}`;
}

function updateBanners() {
  const pageData = state.pages[state.currentPage - 1];
  els.restrictedBanner.hidden = state.canExtract;

  const showNoText = Boolean(state.canExtract && pageData && pageData.status === 'no-text');
  els.noTextBanner.hidden = !showNoText;
  if (showNoText) {
    els.noTextPageLabel.textContent = `Page ${state.currentPage}`;
  }
}

function updateActionButtons() {
  const hasDoc = state.numPages > 0;
  const blocked = !hasDoc || !state.canExtract || state.isBusyExtracting || state.isBusyOcr;
  const hasSelection = state.selectedPages.size > 0;

  els.prevPageBtn.disabled = !hasDoc || state.currentPage <= 1;
  els.nextPageBtn.disabled = !hasDoc || state.currentPage >= state.numPages;
  els.pageNumberInput.value = String(state.currentPage);
  els.zoomLevelLabel.textContent = `${Math.round(state.zoomScale * 100)}%`;

  els.extractCurrentBtn.disabled = blocked;
  els.extractSelectedBtn.disabled = blocked || !hasSelection;
  els.extractAllBtn.disabled = blocked;

  els.ocrCurrentBtn.disabled = blocked;
  els.ocrSelectedBtn.disabled = blocked || !hasSelection;
  els.bannerRunOcrBtn.disabled = blocked;

  const currentPageText = state.pages[state.currentPage - 1]?.text || '';
  const hasAnyExtractedText = state.pages.some((p) => p.text && p.text.trim().length > 0);
  const hasVisibleText = state.viewMode === 'current' ? currentPageText.trim().length > 0 : hasAnyExtractedText;

  els.copyPageBtn.disabled = !currentPageText.trim();
  els.copySelectionBtn.disabled = !hasVisibleText;
  els.copyAllBtn.disabled = !hasAnyExtractedText;
  els.exportMdBtn.disabled = !hasAnyExtractedText;
  els.exportTxtBtn.disabled = !hasAnyExtractedText;

  const visibleText =
    state.viewMode === 'current'
      ? currentPageText
      : buildCombinedText(state.pages, { includePageHeaders: false });
  const stats = computeTextStats(visibleText);
  if (stats.words > 0) {
    els.textStatsLabel.textContent = `${stats.words} ${stats.words === 1 ? 'word' : 'words'} • ${stats.chars} chars`;
    els.textStatsLabel.hidden = false;
  } else {
    els.textStatsLabel.hidden = true;
  }
}

function renderExtractedText() {
  const container = els.extractedTextContent;
  container.innerHTML = '';
  state.matchElements = [];

  if (!state.numPages) {
    els.extractedTextEmpty.hidden = false;
    container.hidden = true;
    updateSearchUi(0);
    return;
  }

  const pagesToShow =
    state.viewMode === 'current'
      ? [state.pages[state.currentPage - 1]].filter((p) => p && p.text.trim().length > 0)
      : state.pages.filter((p) => p.text.trim().length > 0);

  if (pagesToShow.length === 0) {
    els.extractedTextEmpty.hidden = false;
    container.hidden = true;
    updateSearchUi(0);
    return;
  }

  els.extractedTextEmpty.hidden = true;
  container.hidden = false;

  const query = state.searchQuery.trim();
  let globalOffset = 0;

  // First pass count if activeMatchIndex needs clamping
  for (const pageData of pagesToShow) {
    const block = document.createElement('div');
    block.className = 'extracted-page-block';

    const heading = document.createElement('div');
    heading.className = 'extracted-page-heading';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = `Page ${pageData.pageNumber}`;
    const sourceSpan = document.createElement('span');
    sourceSpan.textContent = pageData.status === 'ocr' ? 'OCR' : 'PDF Text Layer';
    heading.append(titleSpan, sourceSpan);

    const body = document.createElement('div');
    const res = appendHighlightedText(
      body,
      pageData.text,
      query,
      globalOffset,
      state.activeMatchIndex
    );
    globalOffset = res.nextGlobalOffset;
    state.matchElements.push(...res.matchElements);

    block.append(heading, body);
    container.appendChild(block);
  }

  if (state.matchElements.length > 0 && state.activeMatchIndex >= state.matchElements.length) {
    state.activeMatchIndex = 0;
    // Re-apply active class cleanly
    state.matchElements.forEach((el, idx) => el.classList.toggle('is-active', idx === 0));
  }

  updateSearchUi(state.matchElements.length);
  scrollToActiveMatch();
}

function updateSearchUi(totalMatches) {
  const hasQuery = state.searchQuery.trim().length > 0;
  els.clearSearchBtn.hidden = !hasQuery;
  els.prevMatchBtn.disabled = totalMatches === 0;
  els.nextMatchBtn.disabled = totalMatches === 0;

  if (!hasQuery) {
    els.searchMatchCount.textContent = '';
  } else if (totalMatches === 0) {
    els.searchMatchCount.textContent = '0 / 0';
  } else {
    els.searchMatchCount.textContent = `${state.activeMatchIndex + 1} / ${totalMatches}`;
  }
}

function scrollToActiveMatch() {
  const active = state.matchElements[state.activeMatchIndex];
  if (active) {
    active.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

function stepSearchMatch(delta) {
  const total = state.matchElements.length;
  if (total === 0) return;
  state.matchElements[state.activeMatchIndex]?.classList.remove('is-active');
  state.activeMatchIndex = (state.activeMatchIndex + delta + total) % total;
  state.matchElements[state.activeMatchIndex]?.classList.add('is-active');
  updateSearchUi(total);
  scrollToActiveMatch();
}

function updateAllControls() {
  updateCurrentPageStatusChip();
  syncPageSelectorStyles();
  updateBanners();
  renderExtractedText();
  updateActionButtons();
}

async function extractPages(pageNumbers, { silentToast = false } = {}) {
  if (!state.canExtract) {
    notifications.warning('Text extraction is disabled because this PDF restricts copying.');
    return;
  }
  const uniquePages = [...new Set(pageNumbers)]
    .filter((n) => n >= 1 && n <= state.numPages)
    .sort((a, b) => a - b);

  if (uniquePages.length === 0) {
    notifications.warning('Please select at least one page to extract.');
    return;
  }

  state.isBusyExtracting = true;
  updateActionButtons();

  let extractedCount = 0;
  let noTextCount = 0;

  try {
    for (const pageNum of uniquePages) {
      if (!pdfEngine.pdfDoc) break;
      const pageState = state.pages[pageNum - 1];
      try {
        const res = await extractPageText(pdfEngine, pageNum, {
          preserveParagraphs: state.settings.preserveParagraphs,
        });
        if (res.hasUsableText) {
          pageState.status = 'extracted';
          pageState.text = res.text;
          pageState.error = null;
          extractedCount += 1;
        } else {
          pageState.status = 'no-text';
          pageState.text = '';
          pageState.error = null;
          noTextCount += 1;
        }
      } catch (err) {
        pageState.status = 'error';
        pageState.error = toUserFriendlyMessage(err);
      }

      if (pageNum === state.currentPage || state.viewMode === 'all') {
        updateAllControls();
      } else {
        syncPageSelectorStyles();
      }
      await yieldToUi();
    }
  } finally {
    state.isBusyExtracting = false;
    updateAllControls();
  }

  if (!silentToast) {
    if (noTextCount > 0 && extractedCount === 0) {
      notifications.warning(
        `No usable text layer found on ${noTextCount} ${noTextCount === 1 ? 'page' : 'pages'}. Use OCR if authorized.`
      );
    } else if (noTextCount > 0) {
      notifications.info(
        `Extracted ${extractedCount} page(s). ${noTextCount} page(s) have no text layer and may require OCR.`
      );
    } else {
      notifications.success(`Extracted text from ${extractedCount} ${extractedCount === 1 ? 'page' : 'pages'}.`);
    }
  }
}

function requestOcrForPages(pageNumbers) {
  if (!state.canExtract) {
    notifications.warning('OCR is disabled because this PDF restricts content extraction.');
    return;
  }

  const uniquePages = [...new Set(pageNumbers)]
    .filter((n) => n >= 1 && n <= state.numPages)
    .sort((a, b) => a - b);

  if (uniquePages.length === 0) {
    notifications.warning('Select at least one page for OCR.');
    return;
  }

  const langCode = els.ocrLanguageSelect.value;
  if (!languageRegistry.isReady(langCode)) {
    notifications.warning(
      `Load a local ${langCode}.traineddata.gz file first using "Load .traineddata", or switch OCR Language to English.`
    );
    return;
  }

  if (state.settings.confirmOcrBeforeRun && !state.ocrSessionConfirmed) {
    state.pendingOcrPages = uniquePages;
    const pageListPreview =
      uniquePages.length === 1
        ? `Page ${uniquePages[0]}`
        : `${uniquePages.length} pages (${uniquePages.slice(0, 5).join(', ')}${uniquePages.length > 5 ? '...' : ''})`;
    els.ocrConfirmSummary.textContent = `You are about to run local OCR (${langCode.toUpperCase()}) on ${pageListPreview}.`;
    els.ocrSkipSessionConfirm.checked = false;
    els.ocrConfirmModal.hidden = false;
    return;
  }

  runOcrBatch(uniquePages);
}

async function runOcrBatch(pageNumbers) {
  const langCode = els.ocrLanguageSelect.value;
  state.isBusyOcr = true;
  els.ocrProgressPanel.hidden = false;
  updateOcrProgressUi('Starting local OCR engine...', 0);
  updateActionButtons();

  let completed = 0;
  let failed = 0;

  try {
    for (let i = 0; i < pageNumbers.length; i++) {
      if (!pdfEngine.pdfDoc || ocrEngine.cancelled) break;
      const pageNum = pageNumbers[i];
      const pageState = state.pages[pageNum - 1];

      updateOcrProgressUi(`OCR Page ${pageNum} (${i + 1} of ${pageNumbers.length}) — Rendering...`, (i / pageNumbers.length) * 100);
      let canvas = null;

      try {
        canvas = await pdfEngine.renderPageForOcr(pageNum);
        const res = await ocrEngine.recognizeCanvas(canvas, langCode, ({ status, progress }) => {
          const overall = ((i + progress) / pageNumbers.length) * 100;
          updateOcrProgressUi(`OCR Page ${pageNum} (${i + 1} of ${pageNumbers.length}) — ${status}`, overall);
        });

        if (res.text.trim().length > 0) {
          pageState.text = res.text;
          pageState.status = 'ocr';
          pageState.error = null;
        } else {
          pageState.text = '';
          pageState.status = 'no-text';
          pageState.error = 'OCR did not detect readable text on this page.';
        }
        completed += 1;
      } catch (err) {
        if (err?.code === 'OCR_CANCELLED') {
          notifications.info('OCR processing cancelled.');
          break;
        }
        pageState.status = 'error';
        pageState.error = toUserFriendlyMessage(err);
        failed += 1;
      } finally {
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
      }

      updateAllControls();
      await yieldToUi();
    }

    if (!ocrEngine.cancelled) {
      if (failed > 0 && completed === 0) {
        notifications.error(`OCR failed on ${failed} ${failed === 1 ? 'page' : 'pages'}.`);
      } else if (failed > 0) {
        notifications.warning(`OCR finished ${completed} page(s) with ${failed} error(s).`);
      } else if (completed > 0) {
        updateOcrProgressUi('OCR complete', 100);
        notifications.success(`OCR completed for ${completed} ${completed === 1 ? 'page' : 'pages'}.`);
      }
    }
  } catch (err) {
    notifications.error(toUserFriendlyMessage(err));
  } finally {
    state.isBusyOcr = false;
    ocrEngine.cancelled = false;
    els.ocrProgressPanel.hidden = true;
    updateAllControls();
  }
}

function updateOcrProgressUi(label, percent) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  els.ocrProgressLabel.textContent = label;
  els.ocrProgressPercent.textContent = `${clamped}%`;
  els.ocrProgressFill.style.width = `${clamped}%`;
  els.ocrProgressBar.setAttribute('aria-valuenow', String(clamped));
}

async function handleCopyPage() {
  const text = state.pages[state.currentPage - 1]?.text || '';
  try {
    await copyTextToClipboard(text);
    notifications.success(`Copied Page ${state.currentPage} text to clipboard.`);
  } catch (err) {
    notifications.error(toUserFriendlyMessage(err));
  }
}

async function handleCopySelection() {
  const selection = window.getSelection();
  const selectedText = selection ? selection.toString() : '';
  if (!selectedText.trim() || !els.extractedTextContent.contains(selection.anchorNode)) {
    notifications.info('Highlight text inside the extracted text panel first, then click Copy Selection.');
    return;
  }
  try {
    await copyTextToClipboard(selectedText);
    notifications.success('Copied selected text to clipboard.');
  } catch (err) {
    notifications.error(toUserFriendlyMessage(err));
  }
}

async function handleCopyAll() {
  const combined = buildCombinedText(state.pages, {
    includePageHeaders: state.settings.includePageHeaders,
  });
  try {
    await copyTextToClipboard(combined);
    notifications.success('Copied all extracted text to clipboard.');
  } catch (err) {
    notifications.error(toUserFriendlyMessage(err));
  }
}

async function handleExportTxt() {
  const combined = buildCombinedText(state.pages, {
    includePageHeaders: state.settings.includePageHeaders,
  });
  try {
    const res = await downloadTextFile(combined, state.fileName);
    notifications.success(`Exported "${res.filename}".`);
  } catch (err) {
    notifications.error(toUserFriendlyMessage(err));
  }
}

async function handleExportMd() {
  const markdown = buildMarkdownText(state.pages, state.fileName, {
    includePageHeaders: state.settings.includePageHeaders,
  });
  try {
    const res = await downloadMarkdownFile(markdown, state.fileName);
    notifications.success(`Exported "${res.filename}".`);
  } catch (err) {
    notifications.error(toUserFriendlyMessage(err));
  }
}

async function checkPendingTabImport() {
  try {
    if (!chrome?.storage?.session) return;
    const data = await chrome.storage.session.get('pendingTabImport');
    const pending = data?.pendingTabImport;
    if (!pending || !pending.url) return;

    // Immediately remove transient handoff so nothing persists
    await chrome.storage.session.remove('pendingTabImport');

    els.tabImportNotice.hidden = false;
    els.tabImportTitle.textContent = `Importing "${pending.title || 'Tab PDF'}"...`;
    els.tabImportMessage.textContent = 'Attempting to fetch the PDF locally from the tab URL.';

    const resp = await fetch(pending.url);
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const buf = await resp.arrayBuffer();
    const urlName = pending.url.split('/').pop()?.split('?')[0] || 'tab-document.pdf';
    await loadPdfBuffer(buf, urlName.endsWith('.pdf') ? urlName : `${urlName}.pdf`);
  } catch (err) {
    els.tabImportNotice.hidden = false;
    els.tabImportTitle.textContent = 'Direct Tab PDF Import Unavailable';
    els.tabImportMessage.textContent =
      'Chrome’s PDF viewer or server access controls (CORS/authentication/file:// rules) prevented reading the tab directly. Please save the PDF to your computer and upload it below.';
  }
}

function wireEvents() {
  // File picker & drag-and-drop
  els.chooseFileBtn.addEventListener('click', () => els.fileInput.click());
  els.replacePdfBtn.addEventListener('click', () => els.fileInput.click());
  els.removePdfBtn.addEventListener('click', () => removeCurrentDocument(true));

  els.fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await openPdfFile(file);
    }
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    els.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      els.dropZone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    els.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      els.dropZone.classList.remove('is-dragover');
    });
  });

  els.dropZone.addEventListener('drop', async (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      await openPdfFile(file);
    }
  });

  els.dismissTabNoticeBtn.addEventListener('click', () => {
    els.tabImportNotice.hidden = true;
  });

  // Page navigation & zoom
  els.prevPageBtn.addEventListener('click', () => goToPage(state.currentPage - 1));
  els.nextPageBtn.addEventListener('click', () => goToPage(state.currentPage + 1));
  els.pageNumberInput.addEventListener('change', () => goToPage(els.pageNumberInput.value));
  els.pageNumberInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      goToPage(els.pageNumberInput.value);
    }
  });

  els.zoomOutBtn.addEventListener('click', async () => {
    state.zoomScale = Math.max(0.5, Number((state.zoomScale - 0.15).toFixed(2)));
    els.zoomLevelLabel.textContent = `${Math.round(state.zoomScale * 100)}%`;
    await renderCurrentPage();
  });

  els.zoomInBtn.addEventListener('click', async () => {
    state.zoomScale = Math.min(2.5, Number((state.zoomScale + 0.15).toFixed(2)));
    els.zoomLevelLabel.textContent = `${Math.round(state.zoomScale * 100)}%`;
    await renderCurrentPage();
  });

  // Page selection helpers
  els.selectAllPagesBtn.addEventListener('click', () => {
    for (let i = 1; i <= state.numPages; i++) state.selectedPages.add(i);
    syncPageSelectorStyles();
    updateActionButtons();
  });

  els.selectScannedPagesBtn.addEventListener('click', () => {
    state.selectedPages.clear();
    for (const p of state.pages) {
      if (p.status === 'no-text') state.selectedPages.add(p.pageNumber);
    }
    syncPageSelectorStyles();
    updateActionButtons();
    if (state.selectedPages.size === 0) {
      notifications.info('No pages are currently flagged as scanned. Extract pages first to detect empty text layers.');
    }
  });

  els.clearPageSelectionBtn.addEventListener('click', () => {
    state.selectedPages.clear();
    syncPageSelectorStyles();
    updateActionButtons();
  });

  // View mode switch
  els.viewCurrentPageBtn.addEventListener('click', () => {
    state.viewMode = 'current';
    els.viewCurrentPageBtn.classList.add('is-active');
    els.viewCurrentPageBtn.setAttribute('aria-selected', 'true');
    els.viewAllPagesBtn.classList.remove('is-active');
    els.viewAllPagesBtn.setAttribute('aria-selected', 'false');
    state.activeMatchIndex = 0;
    updateAllControls();
  });

  els.viewAllPagesBtn.addEventListener('click', () => {
    state.viewMode = 'all';
    els.viewAllPagesBtn.classList.add('is-active');
    els.viewAllPagesBtn.setAttribute('aria-selected', 'true');
    els.viewCurrentPageBtn.classList.remove('is-active');
    els.viewCurrentPageBtn.setAttribute('aria-selected', 'false');
    state.activeMatchIndex = 0;
    updateAllControls();
  });

  // Extraction buttons
  els.extractCurrentBtn.addEventListener('click', () => extractPages([state.currentPage]));
  els.extractSelectedBtn.addEventListener('click', () => extractPages([...state.selectedPages]));
  els.extractAllBtn.addEventListener('click', () => {
    const all = Array.from({ length: state.numPages }, (_, i) => i + 1);
    extractPages(all);
  });

  // Search
  els.searchInput.addEventListener('input', () => {
    state.searchQuery = els.searchInput.value;
    state.activeMatchIndex = 0;
    renderExtractedText();
  });

  els.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      stepSearchMatch(e.shiftKey ? -1 : 1);
    }
  });

  els.prevMatchBtn.addEventListener('click', () => stepSearchMatch(-1));
  els.nextMatchBtn.addEventListener('click', () => stepSearchMatch(1));
  els.clearSearchBtn.addEventListener('click', () => {
    state.searchQuery = '';
    state.activeMatchIndex = 0;
    els.searchInput.value = '';
    renderExtractedText();
  });

  // Workspace keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

    if (e.key === 'Escape') {
      els.shortcutsModal.hidden = true;
      els.settingsModal.hidden = true;
      return;
    }

    if (els.workspaceView.hidden) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      els.searchInput.focus();
      els.searchInput.select();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
      if (!els.copyPageBtn.disabled) {
        e.preventDefault();
        handleCopyPage();
      }
      return;
    }

    if (isTyping) return;

    if (e.key === '?' || (e.shiftKey && e.key === '/')) {
      e.preventDefault();
      els.shortcutsModal.hidden = !els.shortcutsModal.hidden;
    } else if (e.key === 'ArrowLeft' && state.currentPage > 1) {
      e.preventDefault();
      goToPage(state.currentPage - 1);
    } else if (e.key === 'ArrowRight' && state.currentPage < state.numPages) {
      e.preventDefault();
      goToPage(state.currentPage + 1);
    }
  });

  // OCR controls
  els.ocrLanguageSelect.addEventListener('change', async () => {
    const code = els.ocrLanguageSelect.value;
    state.settings = await saveSettings({ ocrLanguage: code });
    updateCustomLangButtonVisibility();
  });

  els.loadCustomLangBtn.addEventListener('click', () => {
    els.customLangInput.click();
  });

  els.customLangInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const code = els.ocrLanguageSelect.value;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      languageRegistry.registerCustomData(code, bytes);
      renderLanguageSelect();
      notifications.success(`Loaded local language pack for ${code.toUpperCase()} (${file.name}).`);
    } catch (err) {
      notifications.error(toUserFriendlyMessage(err));
    } finally {
      els.customLangInput.value = '';
    }
  });

  els.ocrCurrentBtn.addEventListener('click', () => requestOcrForPages([state.currentPage]));
  els.bannerRunOcrBtn.addEventListener('click', () => requestOcrForPages([state.currentPage]));
  els.ocrSelectedBtn.addEventListener('click', () => requestOcrForPages([...state.selectedPages]));
  els.cancelOcrBtn.addEventListener('click', async () => {
    await ocrEngine.cancel();
  });

  // OCR confirmation modal
  const closeOcrConfirm = () => {
    els.ocrConfirmModal.hidden = true;
    state.pendingOcrPages = null;
  };
  els.closeOcrConfirmBtn.addEventListener('click', closeOcrConfirm);
  els.cancelOcrConfirmBtn.addEventListener('click', closeOcrConfirm);
  els.proceedOcrConfirmBtn.addEventListener('click', () => {
    const pages = state.pendingOcrPages;
    if (els.ocrSkipSessionConfirm.checked) {
      state.ocrSessionConfirmed = true;
    }
    closeOcrConfirm();
    if (pages && pages.length > 0) {
      runOcrBatch(pages);
    }
  });

  // Password modal
  const cancelPassword = () => {
    state.pendingBuffer = null;
    state.pendingFileName = '';
    closePasswordModal();
    notifications.info('Password entry cancelled.');
  };
  els.closePasswordModalBtn.addEventListener('click', cancelPassword);
  els.cancelPasswordBtn.addEventListener('click', cancelPassword);
  els.passwordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pwd = els.pdfPasswordInput.value;
    if (!state.pendingBuffer || !pwd) return;
    await loadPdfBuffer(state.pendingBuffer, state.pendingFileName, pwd);
  });

  // Copy & Export
  els.copyPageBtn.addEventListener('click', handleCopyPage);
  els.copySelectionBtn.addEventListener('click', handleCopySelection);
  els.copyAllBtn.addEventListener('click', handleCopyAll);
  els.exportMdBtn.addEventListener('click', handleExportMd);
  els.exportTxtBtn.addEventListener('click', handleExportTxt);

  // Shortcuts Modal
  els.openShortcutsBtn.addEventListener('click', () => {
    els.shortcutsModal.hidden = false;
  });
  els.closeShortcutsBtn.addEventListener('click', () => {
    els.shortcutsModal.hidden = true;
  });

  // Theme & Settings
  els.themeToggleBtn.addEventListener('click', async () => {
    const nextTheme = state.settings.theme === 'dark' ? 'light' : 'dark';
    state.settings = await saveSettings({ theme: nextTheme });
    syncThemeUi(nextTheme);
  });

  els.openSettingsBtn.addEventListener('click', () => {
    els.settingThemeSelect.value = state.settings.theme;
    els.settingPreserveParagraphs.checked = state.settings.preserveParagraphs;
    els.settingIncludeHeaders.checked = state.settings.includePageHeaders;
    els.settingConfirmOcr.checked = state.settings.confirmOcrBeforeRun;
    els.settingsModal.hidden = false;
  });

  els.closeSettingsBtn.addEventListener('click', () => {
    els.settingsModal.hidden = true;
  });

  els.settingThemeSelect.addEventListener('change', async () => {
    state.settings = await saveSettings({ theme: els.settingThemeSelect.value });
    syncThemeUi(state.settings.theme);
  });

  els.settingPreserveParagraphs.addEventListener('change', async () => {
    state.settings = await saveSettings({ preserveParagraphs: els.settingPreserveParagraphs.checked });
  });

  els.settingIncludeHeaders.addEventListener('change', async () => {
    state.settings = await saveSettings({ includePageHeaders: els.settingIncludeHeaders.checked });
  });

  els.settingConfirmOcr.addEventListener('change', async () => {
    state.settings = await saveSettings({ confirmOcrBeforeRun: els.settingConfirmOcr.checked });
  });

  els.clearSessionBtn.addEventListener('click', async () => {
    languageRegistry.clearCustomData();
    renderLanguageSelect();
    await removeCurrentDocument(false);
    els.settingsModal.hidden = true;
    notifications.success('Workspace reset and temporary memory cleared.');
  });

  // Listen for pending imports sent from service worker if workspace tab was reused
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type === 'CHECK_PENDING_IMPORT') {
        checkPendingTabImport();
      }
    });
  }

  // Cleanup memory on tab close
  window.addEventListener('beforeunload', () => {
    pdfEngine.dispose();
    ocrEngine.terminate();
  });
}

async function init() {
  state.settings = await loadSettings();
  syncThemeUi(state.settings.theme);
  renderLanguageSelect();

  onSettingsChanged((updated) => {
    state.settings = updated;
    syncThemeUi(updated.theme);
  });

  wireEvents();
  await checkPendingTabImport();
}

init();
