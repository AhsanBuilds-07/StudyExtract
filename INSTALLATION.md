# Installation & Publishing Guide

## 1. Load Unpacked Extension Locally (Development / Student Use)

Because all runtime dependencies (`vendor/pdfjs` and `vendor/tesseract`) are packaged locally inside the repository, **no build step or `npm install` is required** to run StudyExtract in Chrome.

### Windows / macOS / Linux

1. Download or clone the `StudyExtract` repository to your computer.
2. Open **Google Chrome** and navigate to `chrome://extensions/`.
3. Turn on **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked**.
5. Select the `StudyExtract` folder (the directory containing `manifest.json`).
6. Pin **StudyExtract** from the Chrome puzzle-piece Extensions menu for one-click access.

### Optional: Accessing `file://` PDFs from Browser Tabs

By default, Chrome blocks extensions from reading `file://` URLs.
- You do **not** need to enable this setting to use StudyExtract: dragging and dropping any local PDF into the StudyExtract workspace always works without extra permissions.
- If you specifically want the popup's *Import Current Tab PDF* button to attempt loading open `file://` PDF tabs, open `chrome://extensions/`, click **Details** on StudyExtract, and enable **Allow access to file URLs**.

---

## 2. Re-syncing Vendor Assets & Running Automated Tests (Developers)

Requires **Node.js 20+** and **npm**:

```bash
# Install dev/test dependencies (Playwright, pdf-lib, pdfjs-dist, tesseract.js)
npm install

# Re-sync minimal local runtime assets into vendor/
npm run sync-vendor

# Regenerate extension PNG icons
npm run generate-icons

# Run unit tests, generate PDF fixtures, and run real Chromium MV3 E2E tests
npm test
```

> Note: On Linux/macOS/Windows, Playwright's Chromium (`npx playwright install chromium`) is used by `npm run test:e2e` because Google Chrome branded binaries restrict `--load-extension` from the command line.

---

## 3. Using Hindi or Gujarati Local OCR Data

English (`eng`) is bundled offline in `vendor/tesseract/lang-data/eng.traineddata.gz`.
To run local OCR in **Hindi (`hin`)** or **Gujarati (`guj`)** without adding network calls:

1. Obtain the official Tesseract 4.0 `lstm` traineddata file (`hin.traineddata.gz` or `guj.traineddata.gz`).
2. In the StudyExtract workspace, select **Hindi** or **Gujarati** in the **OCR Language** dropdown.
3. Click **Load .traineddata** and choose your local `.traineddata` or `.traineddata.gz` file.
4. Run OCR as normal—the language model stays in memory for your session and is cleared when you close or reset the workspace.

---

## 4. Packaging for Future Chrome Web Store Publishing

1. Ensure `manifest.json` version matches `CHANGELOG.md` and `package.json`.
2. Run `npm test` to confirm all unit and E2E tests pass.
3. Create a clean release ZIP containing **only** runtime extension files (exclude `node_modules/`, `tests/`, `scripts/`, `.git/`, and `.gitignore`):
   - `manifest.json`
   - `assets/`
   - `src/`
   - `vendor/`
4. Verify the ZIP extracts and loads cleanly via `chrome://extensions/` (`Load unpacked`) before uploading to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
5. In the Chrome Web Store **Privacy practices** tab:
   - Declare **Single purpose**: Local PDF text extraction and user-confirmed OCR for study notes.
   - Justify `storage` (UI preferences only), `downloads` (exporting extracted `.txt` study notes), and `activeTab` (detecting an active PDF tab when the user opens the popup).
   - Confirm no user data is collected, sold, or transmitted off-device.
