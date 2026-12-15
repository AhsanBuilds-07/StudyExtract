# Changelog

All notable changes to **StudyExtract** will be documented in this file.

## [1.0.0] - 2026-12-15

### Added
- **Manifest V3 Foundation:** Minimal-permission extension (`storage`, `downloads`, `activeTab`) with MV3 background service worker and WASM CSP support (`'wasm-unsafe-eval'`).
- **Popup & Dedicated Workspace:** Clean light and dark themes (deep forest green palette), drag-and-drop/file-picker PDF import, and browser-tab PDF detection with clear Chrome PDF viewer limitation notices.
- **PDF.js Extraction Engine:** Local page rendering, zoom controls, page navigation, page-by-page or batch text extraction with paragraph/line reconstruction, and empty-text-layer detection.
- **Authorized Local OCR:** Bundled offline Tesseract.js v6 LSTM WASM engine with English (`eng`) built in, confirmation modal before OCR runs, live per-page progress, cancellation, and local `.traineddata(.gz)` architecture for Hindi (`hin`) and Gujarati (`guj`).
- **Copy, Export & Search:** Clipboard copy (page, selection, all pages), UTF-8 `.txt` export via Chrome Downloads API, literal match search with highlighting and prev/next navigation, and accessible toast notifications.
- **Security & Error Handling:** Respects PDF passwords and `PermissionFlag.COPY` restrictions; gracefully handles invalid, empty, corrupted, and large PDFs.
- **Automated Test Suite:** Unit tests (`node --test`) and real Chromium MV3 E2E tests covering all 12 verification scenarios plus security/permission checks.
