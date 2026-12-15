/**
 * PDF.js Engine Wrapper
 *
 * Handles validation, safe local loading, password & permission checks,
 * page rendering, and memory cleanup.
 */

import * as pdfjsLib from '../../vendor/pdfjs/pdf.min.mjs';
import { StudyExtractError } from './errors.js';

function getExtensionUrl(relativePath) {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(relativePath);
  }
  return new URL(`../../${relativePath}`, import.meta.url).href;
}

if (pdfjsLib?.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = getExtensionUrl('vendor/pdfjs/pdf.worker.min.mjs');
}

export const MAX_RECOMMENDED_BYTES = 100 * 1024 * 1024; // 100 MB soft warning threshold
export const HARD_MAX_BYTES = 250 * 1024 * 1024; // 250 MB safety cap to protect browser tab memory

/**
 * Checks whether a byte buffer starts with a valid %PDF- signature within the first 1024 bytes.
 * @param {Uint8Array} bytes
 */
export function hasPdfHeader(bytes) {
  if (!bytes || bytes.length < 5) return false;
  const searchLimit = Math.min(bytes.length, 1024);
  const decoder = new TextDecoder('latin1');
  const head = decoder.decode(bytes.subarray(0, searchLimit));
  return head.includes('%PDF-');
}

/**
 * Evaluates PDF.js permissions array against PermissionFlag.COPY.
 * null means unrestricted; an array means only listed flags are permitted.
 * @param {number[] | null} permissions
 */
export function evaluateExtractionPermission(permissions) {
  if (permissions === null || permissions === undefined) {
    return { canExtract: true, reason: null };
  }
  const copyFlag = pdfjsLib.PermissionFlag?.COPY ?? 0x0010;
  if (Array.isArray(permissions) && permissions.includes(copyFlag)) {
    return { canExtract: true, reason: null };
  }
  return {
    canExtract: false,
    reason: 'This document restricts content copying and extraction in its PDF permissions.',
  };
}

export class PdfEngine {
  constructor() {
    this.pdfDoc = null;
    this.fileName = '';
    this.fileSize = 0;
    this.numPages = 0;
    this.canExtract = true;
    this.activeRenderTask = null;
  }

  /**
   * Validates a File object before reading into memory.
   * @param {File} file
   */
  validateFile(file) {
    if (!file) {
      throw new StudyExtractError('NO_FILE', 'Please select a PDF file.');
    }
    if (file.size === 0) {
      throw new StudyExtractError('EMPTY_FILE', 'The selected file is empty (0 bytes).');
    }
    if (file.size > HARD_MAX_BYTES) {
      throw new StudyExtractError(
        'FILE_TOO_LARGE',
        'This file exceeds the 250 MB local browser memory limit. Please split the PDF into smaller parts.'
      );
    }
    const lowerName = (file.name || '').toLowerCase();
    const isPdfMime = !file.type || file.type === 'application/pdf' || file.type === 'application/x-pdf';
    if (!lowerName.endsWith('.pdf') && !isPdfMime) {
      throw new StudyExtractError(
        'INVALID_FORMAT',
        `Unsupported file format (${file.type || 'unknown'}). Please upload a valid .pdf file.`
      );
    }
  }

  /**
   * Loads a PDF from an ArrayBuffer or Uint8Array.
   * @param {ArrayBuffer|Uint8Array} buffer
   * @param {{ fileName?: string, password?: string }} [options]
   */
  async loadFromBuffer(buffer, options = {}) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);

    if (bytes.byteLength === 0) {
      throw new StudyExtractError('EMPTY_FILE', 'The PDF file contains no data.');
    }
    if (!hasPdfHeader(bytes)) {
      throw new StudyExtractError(
        'INVALID_PDF',
        'This file does not appear to be a valid PDF document (missing %PDF header).'
      );
    }

    await this.dispose();

    const loadingTask = pdfjsLib.getDocument({
      // Pass a fresh copy so PDF.js worker transfer never detaches caller's buffer on password retry
      data: bytes.slice(),
      password: options.password || undefined,
      cMapUrl: getExtensionUrl('vendor/pdfjs/cmaps/'),
      cMapPacked: true,
      standardFontDataUrl: getExtensionUrl('vendor/pdfjs/standard_fonts/'),
      useSystemFonts: false,
      verbosity: pdfjsLib.VerbosityLevel?.ERRORS ?? 0,
    });

    try {
      const pdfDoc = await loadingTask.promise;
      if (!pdfDoc || pdfDoc.numPages < 1) {
        await pdfDoc?.destroy();
        throw new StudyExtractError('EMPTY_PDF', 'This PDF document has zero pages.');
      }

      const rawPermissions = await pdfDoc.getPermissions().catch(() => null);
      const permCheck = evaluateExtractionPermission(rawPermissions);

      this.pdfDoc = pdfDoc;
      this.fileName = options.fileName || 'document.pdf';
      this.fileSize = bytes.byteLength;
      this.numPages = pdfDoc.numPages;
      this.canExtract = permCheck.canExtract;

      return {
        fileName: this.fileName,
        fileSize: this.fileSize,
        numPages: this.numPages,
        canExtract: this.canExtract,
        permissionReason: permCheck.reason,
        isLargeFile: this.fileSize > MAX_RECOMMENDED_BYTES,
      };
    } catch (err) {
      await loadingTask.destroy().catch(() => {});
      if (err instanceof StudyExtractError) {
        throw err;
      }
      if (err?.name === 'PasswordException') {
        const incorrect = err.code === pdfjsLib.PasswordResponses?.INCORRECT_PASSWORD;
        throw new StudyExtractError(
          incorrect ? 'INCORRECT_PASSWORD' : 'NEED_PASSWORD',
          incorrect
            ? 'Incorrect password. Please check the password and try again.'
            : 'This PDF is password-protected.',
          err
        );
      }
      if (err?.name === 'InvalidPDFException') {
        throw new StudyExtractError(
          'CORRUPTED_PDF',
          'This PDF appears corrupted or malformed and cannot be opened.',
          err
        );
      }
      throw new StudyExtractError(
        'LOAD_FAILED',
        'Unable to open this PDF document. It may be damaged or use an unsupported PDF feature.',
        err
      );
    }
  }

  /**
   * Returns a PDFPageProxy for a 1-based page number.
   * @param {number} pageNumber
   */
  async getPage(pageNumber) {
    if (!this.pdfDoc) {
      throw new StudyExtractError('NO_DOCUMENT', 'No PDF document is currently loaded.');
    }
    if (pageNumber < 1 || pageNumber > this.numPages) {
      throw new StudyExtractError('INVALID_PAGE', `Page ${pageNumber} is out of range (1–${this.numPages}).`);
    }
    return this.pdfDoc.getPage(pageNumber);
  }

  /**
   * Renders a PDF page onto a visible preview canvas, cancelling any prior render.
   * @param {number} pageNumber
   * @param {HTMLCanvasElement} canvas
   * @param {number} scale
   */
  async renderPageToCanvas(pageNumber, canvas, scale = 1.25) {
    if (this.activeRenderTask) {
      try {
        this.activeRenderTask.cancel();
      } catch {
        // Ignore cancellation errors on completed tasks.
      }
      this.activeRenderTask = null;
    }

    const page = await this.getPage(pageNumber);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale });

    canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
    canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, viewport.width, viewport.height);

    const renderTask = page.render({
      canvasContext: ctx,
      viewport,
    });
    this.activeRenderTask = renderTask;

    try {
      await renderTask.promise;
    } catch (err) {
      if (err?.name === 'RenderingCancelledException') {
        return { cancelled: true };
      }
      throw new StudyExtractError('RENDER_FAILED', `Could not render page ${pageNumber}.`, err);
    } finally {
      if (this.activeRenderTask === renderTask) {
        this.activeRenderTask = null;
      }
    }

    return { cancelled: false, width: viewport.width, height: viewport.height };
  }

  /**
   * Renders a page to an offscreen canvas optimized for OCR accuracy and safe memory usage.
   * @param {number} pageNumber
   * @returns {Promise<HTMLCanvasElement>}
   */
  async renderPageForOcr(pageNumber) {
    const page = await this.getPage(pageNumber);
    const baseViewport = page.getViewport({ scale: 1 });
    const maxDim = 2400; // Caps memory on giant blueprints/posters while keeping crisp 2x+ text
    const desiredScale = 2.2;
    const clampedScale = Math.min(
      desiredScale,
      maxDim / Math.max(baseViewport.width, baseViewport.height, 1)
    );
    const viewport = page.getViewport({ scale: Math.max(1.0, clampedScale) });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
    }).promise;

    return canvas;
  }

  /**
   * Releases PDF.js document and worker memory.
   */
  async dispose() {
    if (this.activeRenderTask) {
      try {
        this.activeRenderTask.cancel();
      } catch {
        // Ignore
      }
      this.activeRenderTask = null;
    }
    if (this.pdfDoc) {
      try {
        await this.pdfDoc.destroy();
      } catch {
        // Ignore
      }
    }
    this.pdfDoc = null;
    this.fileName = '';
    this.fileSize = 0;
    this.numPages = 0;
    this.canExtract = true;
  }
}
