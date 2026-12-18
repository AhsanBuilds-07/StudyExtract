import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const fixturesDir = path.join(rootDir, 'tests', 'fixtures');

function fixture(name) {
  return path.join(fixturesDir, name);
}

async function waitForToast(page, pattern) {
  await page.waitForFunction(
    (regexStr) => {
      const re = new RegExp(regexStr, 'i');
      const toasts = [...document.querySelectorAll('.se-toast-msg')];
      return toasts.some((el) => re.test(el.textContent || ''));
    },
    pattern.source,
    { timeout: 15000 }
  );
}

async function clearToasts(page) {
  await page.evaluate(() => {
    document.querySelectorAll('.se-toast').forEach((el) => el.remove());
  });
}

async function uploadFixture(page, fileName) {
  await page.setInputFiles('#fileInput', fixture(fileName));
}

async function runTests() {
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'studyextract-chrome-'));
  const downloadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'studyextract-dl-'));

  console.log('Launching Chrome for Testing with StudyExtract unpacked extension...');
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    acceptDownloads: true,
    downloadsPath: downloadDir,
    args: [
      '--no-sandbox',
      '--disable-gpu',
      `--disable-extensions-except=${rootDir}`,
      `--load-extension=${rootDir}`,
    ],
  });

  // Grant clipboard permissions for testing Copy actions
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);

  const runtimeErrors = [];
  context.on('page', (pg) => {
    pg.on('pageerror', (err) => {
      console.error('PAGEERROR:', pg.url(), err.message);
      runtimeErrors.push(`pageerror (${pg.url()}): ${err.message}`);
    });
    pg.on('console', (msg) => {
      if (msg.type() === 'error') {
        console.log('CONSOLE ERROR:', pg.url(), msg.text());
      }
    });
  });

  try {
    // 1. Verify Extension Installation & Service Worker
    let [serviceWorker] = context.serviceWorkers();
    if (!serviceWorker) {
      serviceWorker = await context.waitForEvent('serviceworker', { timeout: 15000 });
    }
    const extId = new URL(serviceWorker.url()).host;
    const extOrigin = `chrome-extension://${extId}`;
    assert.ok(extId && extId.length > 10, 'Extension ID should be present');
    console.log(`✔ [12] Extension installed & MV3 service worker active (${extId})`);

    // 2. Test Popup UI + Theme Toggle + Opening Workspace
    const popupPage = await context.newPage();
    popupPage.on('pageerror', (err) => runtimeErrors.push(`Popup pageerror: ${err.message}`));
    await popupPage.goto(`${extOrigin}/src/popup/popup.html`);
    await popupPage.waitForSelector('#openWorkspaceBtn');
    const popupTitle = await popupPage.textContent('.brand-title');
    assert.equal(popupTitle?.trim(), 'StudyExtract');

    // Test popup theme toggle
    await popupPage.click('#themeToggleBtn');
    assert.equal(await popupPage.getAttribute('html', 'data-theme'), 'dark');
    await popupPage.click('#themeToggleBtn');
    assert.equal(await popupPage.getAttribute('html', 'data-theme'), 'light');

    // Click Open StudyExtract Workspace & wait for new tab
    const [workspacePage] = await Promise.all([
      context.waitForEvent('page', { timeout: 10000 }),
      popupPage.click('#openWorkspaceBtn'),
    ]);
    await workspacePage.waitForLoadState('domcontentloaded');
    await workspacePage.waitForSelector('#dropZone');
    workspacePage.on('pageerror', (err) => {
      console.error('WORKSPACE PAGEERROR:', err);
      runtimeErrors.push(`Workspace pageerror: ${err.message}`);
    });
    workspacePage.on('console', (msg) => {
      if (msg.type() === 'error') {
        console.log('WORKSPACE CONSOLE ERROR:', msg.text());
      }
    });
    console.log('✔ [Popup] Popup UI, theme toggle, and Workspace launch verified');

    // 3. Test Invalid / Empty / Corrupted File Uploads
    for (const badFile of ['empty.pdf', 'invalid.pdf', 'corrupted.pdf']) {
      await clearToasts(workspacePage);
      await uploadFixture(workspacePage, badFile);
      await waitForToast(workspacePage, /(empty|valid PDF|corrupted|malformed)/i);
      const importVisible = await workspacePage.isVisible('#importView');
      assert.equal(importVisible, true, `Import view should remain visible after ${badFile}`);
    }
    console.log('✔ [6] Invalid, empty, and corrupted file uploads handled with clear messages');

    // 4. Test Password-Protected PDF (respects password; unlocks only with authorized password)
    await clearToasts(workspacePage);
    await uploadFixture(workspacePage, 'password-protected.pdf');
    await workspacePage.waitForSelector('#passwordModal:not([hidden])', { timeout: 10000 });
    await workspacePage.fill('#pdfPasswordInput', 'wrong-pass');
    await workspacePage.click('#passwordForm button[type="submit"]');
    await workspacePage.waitForSelector('#passwordErrorMsg:not([hidden])', { timeout: 10000 });
    await workspacePage.fill('#pdfPasswordInput', 'study-pass');
    await workspacePage.click('#passwordForm button[type="submit"]');
    await workspacePage.waitForSelector('#workspaceView:not([hidden])', { timeout: 10000 });
    await workspacePage.waitForFunction(() =>
      (document.querySelector('#extractedTextContent')?.textContent || '').includes('Algorithms and Data Structures')
    );
    await workspacePage.click('#removePdfBtn');
    await workspacePage.waitForSelector('#importView:not([hidden])');
    console.log('✔ [Security] Password-protected PDF respected and unlocked only with valid password');

    // 5. Test Owner-Permission-Restricted PDF (COPY denied)
    await clearToasts(workspacePage);
    await uploadFixture(workspacePage, 'restricted-copy.pdf');
    await workspacePage.waitForSelector('#workspaceView:not([hidden])', { timeout: 10000 });
    await workspacePage.waitForSelector('#restrictedBanner:not([hidden])', { timeout: 10000 });
    assert.equal(await workspacePage.isDisabled('#extractAllBtn'), true);
    assert.equal(await workspacePage.isDisabled('#ocrCurrentBtn'), true);
    await workspacePage.click('#removePdfBtn');
    await workspacePage.waitForSelector('#importView:not([hidden])');
    console.log('✔ [Security] Restricted PDF permissions respected (extraction & OCR disabled)');

    // 6. Test Normal Text-Based PDF
    await clearToasts(workspacePage);
    await uploadFixture(workspacePage, 'text-normal.pdf');
    await workspacePage.waitForSelector('#workspaceView:not([hidden])', { timeout: 10000 });
    assert.equal((await workspacePage.textContent('#docFileName'))?.trim(), 'text-normal.pdf');
    assert.equal((await workspacePage.textContent('#docPageCountBadge'))?.trim(), '1 page');
    await workspacePage.waitForFunction(() => {
      const txt = document.querySelector('#extractedTextContent')?.textContent || '';
      return txt.includes('Algorithms and Data Structures') && txt.includes('Second paragraph discusses');
    });
    const normalText = await workspacePage.textContent('#extractedTextContent');
    assert.ok(normalText.includes('\n\n'), 'Paragraph break should be preserved');
    console.log('✔ [1] Normal text-based PDF extraction & paragraph preservation verified');

    // 7. Test Multi-Page PDF + Page Navigation + Extraction + Search + Copy + TXT Download + Themes
    await clearToasts(workspacePage);
    await uploadFixture(workspacePage, 'multipage-5.pdf');
    await workspacePage.waitForFunction(
      () => (document.querySelector('#docPageCountBadge')?.textContent || '').trim() === '5 pages'
    );

    // Navigation: Next, Prev, Page Number Jump
    await workspacePage.click('#nextPageBtn');
    assert.equal(await workspacePage.inputValue('#pageNumberInput'), '2');
    await workspacePage.fill('#pageNumberInput', '4');
    await workspacePage.press('#pageNumberInput', 'Enter');
    assert.equal(await workspacePage.inputValue('#pageNumberInput'), '4');
    await workspacePage.click('#prevPageBtn');
    assert.equal(await workspacePage.inputValue('#pageNumberInput'), '3');
    console.log('✔ [9] Page navigation (Next, Prev, Page Jump, Total Page Count) verified');

    // Extract Selected (pages 2 and 5) before Extract All
    await workspacePage.click('#clearPageSelectionBtn');
    await workspacePage.click('.page-item[data-page="2"] input[type="checkbox"]');
    await workspacePage.click('.page-item[data-page="5"] input[type="checkbox"]');
    await clearToasts(workspacePage);
    await workspacePage.click('#extractSelectedBtn');
    await waitForToast(workspacePage, /Extracted text from 2 pages/i);

    // Extract All Pages & switch to All Extracted view
    await clearToasts(workspacePage);
    await workspacePage.click('#extractAllBtn');
    await waitForToast(workspacePage, /Extracted text from 5 pages/i);
    await workspacePage.click('#viewAllPagesBtn');
    await workspacePage.waitForFunction(() => {
      const txt = document.querySelector('#extractedTextContent')?.textContent || '';
      return txt.includes('Thermodynamics') && txt.includes('Spaced repetition');
    });
    console.log('✔ [3] Multi-page PDF (Extract Selected & Extract All) verified');

    // Search & Highlighting
    await workspacePage.fill('#searchInput', 'StudyExtractVerificationToken');
    await workspacePage.waitForFunction(
      () => (document.querySelector('#searchMatchCount')?.textContent || '').trim() === '1 / 5'
    );
    await workspacePage.click('#nextMatchBtn');
    assert.equal((await workspacePage.textContent('#searchMatchCount'))?.trim(), '2 / 5');
    await workspacePage.click('#prevMatchBtn');
    assert.equal((await workspacePage.textContent('#searchMatchCount'))?.trim(), '1 / 5');
    await workspacePage.click('#clearSearchBtn');
    assert.equal((await workspacePage.textContent('#searchMatchCount'))?.trim(), '');
    console.log('✔ [10] Search, highlighting, and match navigation verified');

    // Copy Page & Copy All
    await clearToasts(workspacePage);
    await workspacePage.click('#copyPageBtn');
    await waitForToast(workspacePage, /Copied Page 3 text/i);
    const copiedPage = await workspacePage.evaluate(() => navigator.clipboard.readText());
    assert.ok(copiedPage.includes('Eigenvalues'), 'Clipboard should hold Page 3 text');

    await clearToasts(workspacePage);
    await workspacePage.click('#copyAllBtn');
    await waitForToast(workspacePage, /Copied all extracted text/i);
    const copiedAll = await workspacePage.evaluate(() => navigator.clipboard.readText());
    assert.ok(copiedAll.includes('--- Page 1 ---') && copiedAll.includes('--- Page 5 ---'));

    // Copy Selection
    await workspacePage.evaluate(() => {
      const container = document.querySelector('#extractedTextContent');
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const idx = node.textContent.indexOf('Eigenvalues');
        if (idx !== -1) {
          const range = document.createRange();
          range.setStart(node, idx);
          range.setEnd(node, idx + 'Eigenvalues'.length);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          break;
        }
      }
    });
    await clearToasts(workspacePage);
    await workspacePage.click('#copySelectionBtn');
    await waitForToast(workspacePage, /Copied selected text/i);
    const copiedSel = await workspacePage.evaluate(() => navigator.clipboard.readText());
    assert.equal(copiedSel, 'Eigenvalues');
    console.log('✔ [7] Copy Page, Copy Selection, and Copy All verified against real clipboard');

    // Verify word/char stats pill & Markdown (.md) export alongside TXT download
    const statsText = (await workspacePage.textContent('#textStatsLabel')) || '';
    assert.match(statsText, /\d+\s+words?\s+•\s+\d+\s+chars/i, 'Word and character stats should be visible');

    await clearToasts(workspacePage);
    await workspacePage.click('#exportMdBtn');
    await waitForToast(workspacePage, /Exported "multipage-5-extracted\.md"/i);
    const mdRecords = await workspacePage.evaluate(
      () =>
        new Promise((resolve) => {
          chrome.downloads.search({ limit: 5, orderBy: ['-startTime'] }, (items) => resolve(items));
        })
    );
    const completedMd = mdRecords.find(
      (d) => d.state === 'complete' && d.mime === 'text/markdown' && d.fileSize > 0
    );
    assert.ok(completedMd, 'Chrome Downloads API should complete text/markdown download');
    const downloadedMd = await fs.readFile(completedMd.filename, 'utf8');
    assert.ok(downloadedMd.includes('# multipage-5') && downloadedMd.includes('## Page 1'));
    console.log('✔ [Export] Markdown (.md) download & word/char stats verified');

    // Keyboard shortcuts: '?' modal, ArrowRight / ArrowLeft page navigation
    await workspacePage.click('#docFileName'); // ensure focus is not in an input
    await workspacePage.keyboard.press('?');
    await workspacePage.waitForSelector('#shortcutsModal:not([hidden])');
    await workspacePage.keyboard.press('Escape');
    await workspacePage.waitForSelector('#shortcutsModal[hidden]', { state: 'attached' });
    const pageBeforeKey = Number(await workspacePage.inputValue('#pageNumberInput'));
    await workspacePage.keyboard.press('ArrowRight');
    await workspacePage.waitForFunction(
      (prev) => Number(document.querySelector('#pageNumberInput')?.value) === prev + 1,
      pageBeforeKey
    );
    await workspacePage.keyboard.press('ArrowLeft');
    await workspacePage.waitForFunction(
      (prev) => Number(document.querySelector('#pageNumberInput')?.value) === prev,
      pageBeforeKey
    );
    console.log('✔ [Shortcuts] Keyboard shortcuts (?, Escape, ArrowLeft/ArrowRight) verified');

    // TXT Download via Chrome Downloads API
    await clearToasts(workspacePage);
    await workspacePage.click('#exportTxtBtn');
    await waitForToast(workspacePage, /Exported "multipage-5-extracted\.txt"/i);
    // Verify file actually appeared on disk in Chrome's downloads directory or via chrome.downloads API
    const downloadRecord = await workspacePage.evaluate(
      () =>
        new Promise((resolve) => {
          chrome.downloads.search({ limit: 5, orderBy: ['-startTime'] }, (items) => resolve(items));
        })
    );
    const completedDl = downloadRecord.find(
      (d) => d.state === 'complete' && d.mime === 'text/plain' && d.fileSize > 0
    );
    assert.ok(completedDl, 'Chrome Downloads API should complete text/plain download');
    const downloadedTxt = await fs.readFile(completedDl.filename, 'utf8');
    assert.ok(downloadedTxt.includes('Thermodynamics') && downloadedTxt.includes('Spaced repetition'));
    console.log('✔ [8] TXT download verified on disk via Chrome Downloads API');

    // Light & Dark Themes + Persistence
    await workspacePage.click('#themeToggleBtn');
    assert.equal(await workspacePage.getAttribute('html', 'data-theme'), 'dark');
    await workspacePage.reload();
    await workspacePage.waitForSelector('#dropZone');
    assert.equal(await workspacePage.getAttribute('html', 'data-theme'), 'dark');
    await workspacePage.click('#themeToggleBtn');
    assert.equal(await workspacePage.getAttribute('html', 'data-theme'), 'light');
    console.log('✔ [11] Light and dark themes + persistence verified');

    // 8. Test Mixed Text & Images PDF
    await clearToasts(workspacePage);
    await uploadFixture(workspacePage, 'mixed-text-image.pdf');
    await workspacePage.waitForFunction(
      () => (document.querySelector('#docPageCountBadge')?.textContent || '').trim() === '3 pages'
    );
    await workspacePage.click('#extractAllBtn');
    await waitForToast(workspacePage, /Extracted 2 page\(s\).*1 page\(s\) have no text layer/i);
    await workspacePage.click('#nextPageBtn'); // Page 2 (scanned image)
    await workspacePage.waitForSelector('#noTextBanner:not([hidden])');
    console.log('✔ [5] Mixed text and image PDF detected text vs scanned page accurately');

    // 9. Test Scanned PDF & User-Confirmed Local Tesseract.js OCR
    await clearToasts(workspacePage);
    await uploadFixture(workspacePage, 'scanned-ocr.pdf');
    await workspacePage.waitForFunction(
      () => (document.querySelector('#docFileName')?.textContent || '').trim() === 'scanned-ocr.pdf'
    );
    // Must detect no usable text layer AND must NOT auto-run OCR without user confirmation!
    await workspacePage.waitForSelector('#noTextBanner:not([hidden])', { timeout: 10000 });
    assert.equal(await workspacePage.isVisible('#ocrProgressPanel'), false, 'OCR must not auto-run');

    await workspacePage.click('#bannerRunOcrBtn');
    await workspacePage.waitForSelector('#ocrConfirmModal:not([hidden])');
    await workspacePage.click('#proceedOcrConfirmBtn');

    // Wait for real offline Tesseract.js WASM OCR to finish
    await waitForToast(workspacePage, /OCR completed for 1 page/i);
    const ocrText = (await workspacePage.textContent('#extractedTextContent')) || '';
    assert.match(ocrText, /Photosynthesis/i, 'OCR should recognize "Photosynthesis"');
    assert.match(ocrText, /chemical energy/i, 'OCR should recognize "chemical energy"');
    console.log('✔ [2] Scanned PDF user-confirmed local Tesseract.js OCR verified:', JSON.stringify(ocrText.slice(0, 90)));

    // 10. Test Large 60-page PDF
    await clearToasts(workspacePage);
    await uploadFixture(workspacePage, 'large-60pages.pdf');
    await workspacePage.waitForFunction(
      () => (document.querySelector('#docPageCountBadge')?.textContent || '').trim() === '60 pages'
    );
    await workspacePage.click('#extractAllBtn');
    await waitForToast(workspacePage, /Extracted text from 60 pages/i);
    await workspacePage.fill('#pageNumberInput', '60');
    await workspacePage.press('#pageNumberInput', 'Enter');
    await workspacePage.waitForFunction(() =>
      (document.querySelector('#extractedTextContent')?.textContent || '').includes('Large Document Page 60 of 60')
    );
    console.log('✔ [4] Large 60-page PDF non-blocking extraction & navigation verified');

    // Clean up session & test Settings modal
    await workspacePage.click('#openSettingsBtn');
    await workspacePage.waitForSelector('#settingsModal:not([hidden])');
    await workspacePage.click('#clearSessionBtn');
    await workspacePage.waitForSelector('#importView:not([hidden])');

    // Test Popup workspace tab reuse (should focus existing workspace tab without opening a duplicate)
    const popupPage2 = await context.newPage();
    await popupPage2.goto(`${extOrigin}/src/popup/popup.html`);
    const pagesBefore = context.pages().length;
    await popupPage2.click('#openWorkspaceBtn');
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(context.pages().length, pagesBefore - 1, 'Reopening workspace should reuse existing workspace tab and close popup');
    console.log('✔ [Popup] Workspace tab reuse verified');

    assert.equal(runtimeErrors.length, 0, `Unexpected runtime errors: ${runtimeErrors.join('; ')}`);
    console.log('\nALL CHROME EXTENSION E2E TESTS PASSED!');
  } finally {
    await context.close();
    await fs.rm(userDataDir, { recursive: true, force: true });
    await fs.rm(downloadDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('E2E Test Failed:', err);
  process.exit(1);
});
