/**
 * Standardized user-friendly errors for StudyExtract.
 */

export class StudyExtractError extends Error {
  /**
   * @param {string} code
   * @param {string} userMessage
   * @param {unknown} [cause]
   */
  constructor(code, userMessage, cause = null) {
    super(userMessage);
    this.name = 'StudyExtractError';
    this.code = code;
    this.userMessage = userMessage;
    if (cause) {
      this.cause = cause;
    }
  }
}

/**
 * Converts unknown runtime / PDF.js / Tesseract.js errors into clear,
 * student-friendly explanations without exposing raw stack traces.
 * @param {unknown} err
 * @returns {string}
 */
export function toUserFriendlyMessage(err) {
  if (err instanceof StudyExtractError) {
    return err.userMessage;
  }

  const msg = String(err?.message || err || '').toLowerCase();
  const name = String(err?.name || '');

  if (name === 'PasswordException' || msg.includes('password')) {
    return 'This PDF is password-protected. Please enter the authorized document password to open it.';
  }
  if (name === 'InvalidPDFException' || msg.includes('invalid pdf')) {
    return 'This file appears to be corrupted or is not a valid PDF document.';
  }
  if (msg.includes('out of memory') || msg.includes('allocation failed') || name === 'RangeError') {
    return 'This PDF is too large for available browser memory. Try closing other tabs or processing fewer pages at a time.';
  }
  if (msg.includes('worker') || msg.includes('wasm') || msg.includes('traineddata')) {
    return 'Required local PDF or OCR resources could not be loaded. Verify the extension installation and reload the workspace.';
  }
  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return 'Could not load the PDF from that URL due to browser or server access restrictions. Download the PDF and open it locally instead.';
  }

  return err?.userMessage || err?.message || 'An unexpected error occurred while processing the PDF.';
}
