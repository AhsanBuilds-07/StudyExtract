/**
 * Copy and File Export Module
 *
 * Handles clipboard copy operations and clean UTF-8 .txt downloads
 * using the Chrome Downloads API.
 */

/**
 * Formats extracted pages into a single readable study text string.
 * @param {Array<{ pageNumber: number, text: string }>} pages
 * @param {{ includePageHeaders?: boolean }} [options]
 */
export function buildCombinedText(pages, options = {}) {
  const includeHeaders = options.includePageHeaders !== false;
  const nonEmpty = pages.filter((p) => p && typeof p.text === 'string' && p.text.trim().length > 0);
  if (nonEmpty.length === 0) return '';

  return nonEmpty
    .map((p) => {
      const clean = p.text.trim();
      return includeHeaders ? `--- Page ${p.pageNumber} ---\n\n${clean}` : clean;
    })
    .join('\n\n');
}

/**
 * Produces a safe .txt export filename from the uploaded PDF filename.
 * @param {string} originalName
 */
export function buildExportFileName(originalName) {
  const base = (originalName || 'studyextract-notes')
    .replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .trim();
  const safeBase = base.length > 0 ? base : 'studyextract-notes';
  return `${safeBase}-extracted.txt`;
}

/**
 * Copies plain text to the user's clipboard.
 * @param {string} text
 */
export async function copyTextToClipboard(text) {
  if (!text || !text.trim()) {
    throw new Error('There is no extracted text to copy.');
  }

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  // Fallback for environments without async Clipboard API
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  if (!ok) {
    throw new Error('Clipboard copy was blocked by the browser.');
  }
}

/**
 * Downloads extracted text as a UTF-8 .txt file via Chrome Downloads API.
 * @param {string} text
 * @param {string} originalPdfName
 * @returns {Promise<{ filename: string, downloadId: number | null }>}
 */
export async function downloadTextFile(text, originalPdfName) {
  if (!text || !text.trim()) {
    throw new Error('There is no extracted text to export.');
  }

  const filename = buildExportFileName(originalPdfName);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  if (typeof chrome !== 'undefined' && chrome.downloads?.download) {
    return new Promise((resolve, reject) => {
      chrome.downloads.download(
        {
          url: blobUrl,
          filename,
          saveAs: false,
        },
        (downloadId) => {
          const lastError = chrome.runtime?.lastError;
          if (lastError || typeof downloadId !== 'number') {
            URL.revokeObjectURL(blobUrl);
            reject(new Error(lastError?.message || 'Download failed.'));
            return;
          }

          if (!chrome.downloads.onChanged) {
            setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
            resolve({ filename, downloadId });
            return;
          }

          let settled = false;
          const cleanup = () => {
            chrome.downloads.onChanged.removeListener(onChanged);
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
          };

          const safetyTimer = setTimeout(() => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve({ filename, downloadId });
          }, 15000);

          const onChanged = (delta) => {
            if (delta.id !== downloadId || !delta.state) return;
            if (delta.state.current === 'complete') {
              if (settled) return;
              settled = true;
              clearTimeout(safetyTimer);
              cleanup();
              resolve({ filename, downloadId });
            } else if (delta.state.current === 'interrupted') {
              if (settled) return;
              settled = true;
              clearTimeout(safetyTimer);
              cleanup();
              reject(new Error(delta.error?.current || 'Download was interrupted.'));
            }
          };

          chrome.downloads.onChanged.addListener(onChanged);
        }
      );
    });
  }

  // Browser fallback when running outside extension context
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
  return { filename, downloadId: null };
}
