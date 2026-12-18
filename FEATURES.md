# StudyExtract Features

## Feature A: PDF Import
- **File Picker & Drag-and-Drop:** Open PDFs directly from your computer using the file chooser or by dragging a PDF onto the dropzone.
- **Document Metadata:** Displays filename, total page count, and PDF extraction permission status.
- **Replace or Remove:** Swap to a different PDF or remove the current document at any time, immediately freeing memory.
- **Browser Tab Integration (Safe & Honest):** When opened from a directly accessible `http://` or `https://` PDF tab, the popup offers a one-click import into the workspace, falling back clearly to local upload when CORS, login, or Chrome PDF viewer isolation prevents direct fetching.

## Feature B: PDF Text Extraction
- **PDF.js Engine:** Reads PDF text layers locally using bundled `pdfjs-dist` with local CMaps and standard fonts.
- **Paragraph & Line Reconstruction:** Analyzes text item coordinates (`x`, `y`, font height) to preserve line breaks and paragraph spacing.
- **Granular Extraction:** Extract the current page, a custom checkbox selection of pages, or the entire document non-blockingly.
- **Empty Layer Detection:** Flags pages with fewer than 5 non-whitespace characters as scanned/image pages (`No usable text layer`).

## Feature C: Authorized Local OCR
- **Tesseract.js Offline WASM:** Runs OCR locally using bundled WebAssembly cores and local LSTM language data.
- **Explicit User Confirmation:** Never automatically runs OCR on pages without user confirmation.
- **Progress & Cancellation:** Displays real-time percentage, active page number (`OCR Page X (i of N)`), status step, and an immediate **Cancel** control.
- **Language Architecture:** English (`eng`) is bundled offline; Hindi (`hin`) and Gujarati (`guj`) are supported via local `.traineddata(.gz)` loading.

## Feature D: Copy & Export
- **Copy Page:** Copies the active page's extracted text to the clipboard.
- **Copy Selection:** Copies any text range highlighted inside the extracted text viewer.
- **Copy All:** Combines all extracted pages (with optional `--- Page N ---` headers) and copies to the clipboard.
- **Export `.TXT` & `.MD`:** Downloads clean UTF-8 `.txt` or structured Markdown (`.md`) study notes via the Chrome Downloads API.
- **Word & Character Stats:** Displays live word and character counts for the active page or combined document.
- **Keyboard Shortcuts:** Supports `ArrowLeft`/`ArrowRight` page stepping, `Ctrl/Cmd + F` search, `Ctrl/Cmd + Shift + C` copy current page, and `?` for the shortcuts reference modal.
- **Visual Feedback:** Displays accessible toast notifications confirming copy and export actions.

## Feature E: Page Navigation
- **Controls:** Previous page, Next page, direct page number input, and zoom controls (`50%`–`250%`).
- **Page Selector Strip:** Displays every page with status indicators (idle, text extracted, scanned/no text, OCR complete, or error) plus *Select All*, *Select Scanned*, and *Clear* helpers.

## Feature F: Search & Highlighting
- **In-Document Search:** Searches across either the current page or all extracted pages (`Ctrl/Cmd + F` or search bar).
- **Safe Highlighting & Navigation:** Highlights all case-insensitive literal matches, displays `current / total` match counts, and provides Next/Previous match jumping with smooth scrolling.

## Security, Privacy & Themes
- **Permission Enforcement:** Checks `pdfDoc.getPermissions()` and disables extraction/OCR when `PermissionFlag.COPY` is denied.
- **Password Respect:** Never bypasses encryption; prompts authorized users to enter the document password when required.
- **Light & Dark Themes:** Deep forest green and neutral surface themes synced between popup and workspace.
