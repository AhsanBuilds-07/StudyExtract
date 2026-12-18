# StudyExtract

> **Read smarter. Extract easier. Study better.**

StudyExtract is a local-first Chrome Extension (Manifest V3) built for university and college students who need to extract readable text from authorized lecture notes, study guides, and academic PDFs—including scanned documents—without uploading files to external servers.

---

## What StudyExtract Does

- **Local PDF Import:** Drag and drop or browse PDFs from your computer directly into a dedicated StudyExtract workspace tab.
- **Readable Text Extraction:** Uses **PDF.js** locally to extract page-by-page text layers while reconstructing lines and paragraph breaks.
- **Scanned Page Detection & Authorized OCR:** Automatically identifies pages with no usable text layer and runs **Tesseract.js** offline in WebAssembly—only after explicit user confirmation.
- **Compliance & Permission Respect:** Never bypasses PDF passwords, encryption, DRM, or document-owner copying restrictions (`PermissionFlag.COPY`).
- **Study-Ready Navigation & Search:** Navigate page by page, jump to specific pages, select subsets of pages, search across extracted content with highlighted matches, and jump between results.
- **Clean Copy & Export:** Copy the current page, highlighted text selection, or all extracted pages, or export as a UTF-8 `.txt` or Markdown (`.md`) file using the Chrome Downloads API.
- **Word Stats & Keyboard Shortcuts:** Live word/character count in the export bar plus keyboard shortcuts (`ArrowLeft`/`ArrowRight`, `Ctrl+F`, `Ctrl+Shift+C`, `?`).
- **Light & Dark Themes:** Minimal, distraction-free interface styled in deep forest green and neutral tones.

---

## How It Works

1. Click the **StudyExtract** toolbar icon to open the popup, then click **Open StudyExtract Workspace** (or choose **Import Current Tab PDF** when viewing a directly accessible PDF tab).
2. Upload or drag-and-drop an authorized PDF into the workspace.
3. StudyExtract validates the PDF header, checks document permissions, and renders pages locally using bundled **PDF.js**.
4. Extract individual pages, selected pages, or the full document.
5. If any pages lack a usable text layer (e.g., scanned pages), StudyExtract flags them clearly and lets you run **local Tesseract.js OCR** after confirming authorization.
6. Search, copy, or export your extracted study text as `.txt`. All document bytes and extracted text live only in browser memory and are cleared when you remove the PDF or close the tab.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Extension Platform | Chrome Extension Manifest V3 |
| UI & Logic | HTML5, CSS3, Vanilla JavaScript (ES6+ Modules) |
| PDF Parsing & Rendering | Local bundled `pdfjs-dist` (`pdf.min.mjs`, `pdf.worker.min.mjs`, `cmaps`, `standard_fonts`) |
| Offline OCR Engine | Local bundled `tesseract.js` + LSTM WASM cores + `eng.traineddata.gz` |
| Preferences & Export | `chrome.storage.local`, `chrome.storage.session`, `chrome.downloads`, `activeTab` |

Zero external servers, zero analytics, zero remote CDNs, and zero website content script injection.

---

## Permissions Explained

StudyExtract requests only the minimum permissions required to function:

- `storage`: Stores non-sensitive UI preferences (theme, paragraph formatting, page headers, OCR confirmation setting) and transient tab-handoff state in `chrome.storage.session`. Never stores PDFs or extracted text permanently.
- `downloads`: Exports extracted text as `.txt` files via `chrome.downloads.download`.
- `activeTab`: Reads the active tab's URL and title *only* when you open the popup, to detect whether the active tab is a PDF you can import.

StudyExtract requests **no** `tabs` (browsing history) permission, **no** `host_permissions`, and injects **no** content scripts into websites.

---

## Installation (Unpacked Development Mode)

See [INSTALLATION.md](INSTALLATION.md) for step-by-step instructions on Windows, macOS, and Linux, running tests, and preparing a Chrome Web Store submission.

Quick start:
1. Clone or download this repository.
2. Open `chrome://extensions/` in Google Chrome.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `StudyExtract` root folder (containing `manifest.json`).

---

## Screenshots & Walkthrough Video

- Installation & Deployment Walkthrough Video: [studyextract-installation-guide.webm](docs/studyextract-installation-guide.webm)

---

## Known Limitations

- **Chrome Built-in PDF Viewer Isolation:** Chrome's built-in PDF viewer renders PDFs in a privileged internal viewer that does not expose document contents or selections to extension content scripts. For `file://` URLs or websites protected by login/CORS, save the PDF locally and drag-and-drop it into the StudyExtract workspace.
- **PDF Export Omitted in v1.0.0:** StudyExtract exports reliable UTF-8 `.txt` files rather than generating new PDFs, avoiding bloated PDF writer dependencies or unreliable Unicode text wrapping.
- **Complex Multi-Column Layouts:** PDFs with dense multi-column academic formatting, complex tables, or mathematical equations may require manual review after text extraction or OCR.
- **OCR Languages:** English (`eng`) is bundled offline by default. Hindi (`hin`) and Gujarati (`guj`) are architecturally wired and can be used immediately by loading a local `.traineddata` or `.traineddata.gz` file in the workspace.
- **Very Large PDFs:** Files over 250 MB are blocked to protect browser tab memory; files over 100 MB display a warning recommending batch extraction.

---

## Future Improvements

- Optional downloadable/bundled language packs for **Hindi (`hin`)** and **Gujarati (`guj`)** alongside English.
- Multi-column reading-order heuristics for two-column research papers.

---

## Documentation

- [Installation & Publishing Guide](INSTALLATION.md)
- [Features Overview](FEATURES.md)
- [Privacy Policy](PRIVACY.md)
- [Changelog](CHANGELOG.md)
