# Privacy Policy — StudyExtract

**Effective Date:** December 15, 2026

StudyExtract is designed with a strict local-first architecture for students and educators.

## 1. Local Processing Only
- All PDF parsing, page rendering, text extraction (via PDF.js), and OCR processing (via Tesseract.js WebAssembly) execute **100% locally** inside your Chrome browser.
- StudyExtract **never uploads**, transmits, or shares your PDF files, page images, or extracted text with any external server, API, or third party.

## 2. No Personal Data Collection
- StudyExtract does **not** collect your name, email address, account identifiers, browsing history, usage analytics, crash telemetry, or document contents.

## 3. Transient Document Memory
- Uploaded PDFs and extracted text are held **only in active browser tab memory** while you work in the StudyExtract workspace.
- Clicking **Remove**, clicking **Clear Workspace & Session Data**, replacing the PDF, or closing the workspace tab clears all temporary document data and terminates OCR workers.
- OCR caching is configured with `cacheMethod: 'none'` so language models and OCR artifacts are not written to persistent IndexedDB storage.

## 4. Chrome Storage Usage
`chrome.storage.local` is used solely to remember your non-sensitive UI preferences:
- Theme (`light` or `dark`)
- Paragraph spacing preference
- Page header inclusion preference
- OCR language selection (`eng`, `hin`, or `guj`)
- OCR confirmation prompt toggle

`chrome.storage.session` is used solely to pass an optional PDF tab URL from the popup to the workspace when you click *Import Current Tab PDF*, and is immediately deleted once read.

## 5. Permissions Audit
- `storage`: Saves UI preferences locally.
- `downloads`: Saves `.txt` exports you explicitly request.
- `activeTab`: Reads only the current tab's URL/title when you click the extension icon.

StudyExtract uses **zero** host permissions and injects **no** scripts into websites.
