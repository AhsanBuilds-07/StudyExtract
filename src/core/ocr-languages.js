/**
 * OCR Language Registry
 *
 * English (eng) is bundled offline inside vendor/tesseract/lang-data/.
 * Hindi (hin) and Gujarati (guj) are architecturally wired so students can
 * drop in local .traineddata or .traineddata.gz files without network calls.
 */

export const OCR_LANGUAGES = Object.freeze({
  eng: {
    code: 'eng',
    label: 'English',
    nativeName: 'English',
    bundled: true,
  },
  hin: {
    code: 'hin',
    label: 'Hindi (हिन्दी)',
    nativeName: 'हिन्दी',
    bundled: false,
  },
  guj: {
    code: 'guj',
    label: 'Gujarati (ગુજરાતી)',
    nativeName: 'ગુજરાતી',
    bundled: false,
  },
});

export class OcrLanguageRegistry {
  constructor() {
    /** @type {Map<string, Uint8Array>} */
    this.customLanguageBuffers = new Map();
  }

  /**
   * Lists languages with current readiness status.
   */
  listLanguages() {
    return Object.values(OCR_LANGUAGES).map((lang) => ({
      ...lang,
      ready: lang.bundled || this.customLanguageBuffers.has(lang.code),
    }));
  }

  /**
   * Checks whether a language code is ready to run offline.
   * @param {string} code
   */
  isReady(code) {
    const entry = OCR_LANGUAGES[code];
    if (!entry) return false;
    return entry.bundled || this.customLanguageBuffers.has(code);
  }

  /**
   * Registers an in-memory traineddata buffer for a supported language code.
   * @param {string} code
   * @param {Uint8Array} bytes
   */
  registerCustomData(code, bytes) {
    if (!OCR_LANGUAGES[code]) {
      throw new Error(`Unsupported OCR language code: ${code}`);
    }
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1024) {
      throw new Error('The selected traineddata file appears empty or invalid.');
    }
    this.customLanguageBuffers.set(code, bytes);
  }

  /**
   * Returns the argument expected by Tesseract.js createWorker/reinitialize.
   * @param {string} code
   * @returns {string | { code: string, data: Uint8Array }}
   */
  resolveWorkerLangArg(code) {
    const entry = OCR_LANGUAGES[code];
    if (!entry) {
      throw new Error(`Unknown OCR language: ${code}`);
    }
    if (entry.bundled) {
      return code;
    }
    const custom = this.customLanguageBuffers.get(code);
    if (!custom) {
      throw new Error(
        `${entry.label} language data is not loaded yet. Select a local ${code}.traineddata.gz file first.`
      );
    }
    return { code, data: custom };
  }

  clearCustomData() {
    this.customLanguageBuffers.clear();
  }
}
