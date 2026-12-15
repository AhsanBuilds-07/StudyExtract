/**
 * Local Tesseract.js OCR Engine
 *
 * Runs 100% offline inside the extension using bundled WASM & worker assets.
 * Supports progress reporting, graceful error recovery, and immediate cancellation.
 */

import Tesseract from '../../vendor/tesseract/tesseract.esm.min.js';
import { StudyExtractError } from './errors.js';

const { createWorker, OEM } = Tesseract;

function getExtensionUrl(relativePath) {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(relativePath);
  }
  return new URL(`../../${relativePath}`, import.meta.url).href;
}

export class OcrEngine {
  /**
   * @param {import('./ocr-languages.js').OcrLanguageRegistry} languageRegistry
   */
  constructor(languageRegistry) {
    this.languageRegistry = languageRegistry;
    this.worker = null;
    this.activeLangCode = null;
    this.cancelled = false;
    this.onProgressCallback = null;
  }

  /**
   * Ensures a local Tesseract worker is initialized for the requested language.
   * @param {string} langCode
   * @param {(info: { status: string, progress: number }) => void} onProgress
   */
  async ensureWorker(langCode, onProgress) {
    this.onProgressCallback = onProgress;

    if (!this.languageRegistry.isReady(langCode)) {
      throw new StudyExtractError(
        'OCR_LANG_MISSING',
        `OCR language "${langCode}" is not available offline yet. Load its local .traineddata.gz file or switch to English.`
      );
    }

    const workerLangArg = this.languageRegistry.resolveWorkerLangArg(langCode);

    if (this.worker && this.activeLangCode === langCode) {
      return this.worker;
    }

    await this.terminate();

    try {
      const worker = await createWorker(workerLangArg, OEM.LSTM_ONLY, {
        workerPath: getExtensionUrl('vendor/tesseract/worker.min.js'),
        corePath: getExtensionUrl('vendor/tesseract'),
        langPath: getExtensionUrl('vendor/tesseract/lang-data'),
        workerBlobURL: false,
        cacheMethod: 'none',
        gzip: true,
        logger: (msg) => {
          if (this.onProgressCallback && msg && typeof msg.progress === 'number') {
            this.onProgressCallback({
              status: msg.status || 'Processing OCR...',
              progress: Math.max(0, Math.min(1, msg.progress)),
            });
          }
        },
        errorHandler: (err) => {
          console.warn('[StudyExtract OCR Worker]', err);
        },
      });

      this.worker = worker;
      this.activeLangCode = langCode;
      return worker;
    } catch (err) {
      await this.terminate();
      throw new StudyExtractError(
        'OCR_INIT_FAILED',
        'Could not initialize the local OCR engine. Verify extension assets and try again.',
        err
      );
    }
  }

  /**
   * Runs OCR on a rendered HTMLCanvasElement.
   * @param {HTMLCanvasElement} canvas
   * @param {string} langCode
   * @param {(info: { status: string, progress: number }) => void} onProgress
   */
  async recognizeCanvas(canvas, langCode, onProgress) {
    this.cancelled = false;
    const worker = await this.ensureWorker(langCode, onProgress);

    if (this.cancelled) {
      throw new StudyExtractError('OCR_CANCELLED', 'OCR processing was cancelled.');
    }

    try {
      const result = await worker.recognize(canvas);
      if (this.cancelled) {
        throw new StudyExtractError('OCR_CANCELLED', 'OCR processing was cancelled.');
      }
      const text = (result?.data?.text || '').replace(/\r\n/g, '\n').trim();
      return {
        text,
        confidence: typeof result?.data?.confidence === 'number' ? result.data.confidence : null,
      };
    } catch (err) {
      if (this.cancelled || err?.code === 'OCR_CANCELLED') {
        throw new StudyExtractError('OCR_CANCELLED', 'OCR processing was cancelled.');
      }
      throw new StudyExtractError(
        'OCR_FAILED',
        'OCR failed on this page. The image may be too blurry, empty, or exceed memory limits.',
        err
      );
    }
  }

  /**
   * Cancels any running OCR batch and terminates the worker to free WASM memory.
   */
  async cancel() {
    this.cancelled = true;
    await this.terminate();
  }

  async terminate() {
    this.onProgressCallback = null;
    if (this.worker) {
      const old = this.worker;
      this.worker = null;
      this.activeLangCode = null;
      try {
        await old.terminate();
      } catch {
        // Ignore worker termination errors
      }
    }
  }
}
