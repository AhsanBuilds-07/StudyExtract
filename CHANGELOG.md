# Changelog

All notable changes to **StudyExtract** will be documented in this file.

## [1.1.0] - 2026-12-18

### Added
- **Markdown (`.md`) Export:** Added `buildMarkdownText`, `downloadMarkdownFile`, and an **Export .MD** action alongside `.TXT` export.
- **Word & Character Count Stats:** Added `computeTextStats` and live word/character counts in the workspace export bar.
- **Keyboard Shortcuts & Modal:** Added `?` help modal, `ArrowLeft`/`ArrowRight` page navigation, `Ctrl/Cmd + Shift + C` page copy, and `Escape` modal dismissal.
- **Walkthrough Video:** Added recorded installation and deployment guide at `docs/studyextract-installation-guide.webm`.

### Fixed
- **Laptop Viewport Fit:** Improved CSS Grid row sizing (`grid-template-rows: minmax(0, 1fr)`) and relaxed panel min-heights so the page selector and export footer remain visible on 1280×720 screens.

## [1.0.0] - 2026-12-15

### Added
- **Manifest V3 Foundation:** Minimal-permission extension (`storage`, `downloads`, `activeTab`) with MV3 background service worker and WASM CSP support (`'wasm-unsafe-eval'`).
- **Popup & Dedicated Workspace:** Clean light and dark themes (deep forest green palette), drag-and-drop/file-picker PDF import, and browser-tab PDF detection with clear Chrome PDF viewer limitation notices.
- **PDF.js Extraction Engine:** Local page rendering, zoom controls, page navigation, page-by-page or batch text extraction with paragraph/line reconstruction, and empty-text-layer detection.
- **Authorized Local OCR:** Bundled offline Tesseract.js v6 LSTM WASM engine with English (`eng`) built in, confirmation modal before OCR runs, live per-page progress, cancellation, and local `.traineddata(.gz)` architecture for Hindi (`hin`) and Gujarati (`guj`).
- **Copy, Export & Search:** Clipboard copy (page, selection, all pages), UTF-8 `.txt` export via Chrome Downloads API, literal match search with highlighting and prev/next navigation, and accessible toast notifications.
- **Security & Error Handling:** Respects PDF passwords and `PermissionFlag.COPY` restrictions; gracefully handles invalid, empty, corrupted, and large PDFs.
- **Automated Test Suite:** Unit tests (`node --test`) and real Chromium MV3 E2E tests covering all 12 verification scenarios plus security/permission checks.
