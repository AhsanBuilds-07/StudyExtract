import test from 'node:test';
import assert from 'node:assert/strict';

import { computeTextStats, formatTextItems } from '../../src/core/text-extractor.js';
import { findMatches } from '../../src/core/search.js';
import { buildCombinedText, buildExportFileName, buildMarkdownText } from '../../src/core/exporter.js';
import { OcrLanguageRegistry } from '../../src/core/ocr-languages.js';
import { hasPdfHeader, evaluateExtractionPermission } from '../../src/core/pdf-engine.js';
import { StudyExtractError, toUserFriendlyMessage } from '../../src/core/errors.js';

test('formatTextItems preserves lines and paragraph gaps', () => {
  const items = [
    { str: 'Chapter 1:', transform: [12, 0, 0, 12, 50, 740], width: 60 },
    { str: 'Introduction', transform: [12, 0, 0, 12, 118, 740], width: 70 },
    { str: 'First line of paragraph.', transform: [12, 0, 0, 12, 50, 724], width: 130 },
    { str: 'Second line of paragraph.', transform: [12, 0, 0, 12, 50, 708], width: 140 },
    { str: 'New paragraph after gap.', transform: [12, 0, 0, 12, 50, 676], width: 140 },
  ];

  const res = formatTextItems(items, { preserveParagraphs: true });
  assert.equal(res.hasUsableText, true);
  assert.equal(
    res.text,
    'Chapter 1: Introduction\nFirst line of paragraph.\nSecond line of paragraph.\n\nNew paragraph after gap.'
  );
});

test('formatTextItems flags empty or whitespace-only text layers', () => {
  assert.equal(formatTextItems([]).hasUsableText, false);
  assert.equal(
    formatTextItems([{ str: '   ', transform: [12, 0, 0, 12, 0, 0], width: 10 }]).hasUsableText,
    false
  );
  assert.equal(
    formatTextItems([{ str: '12', transform: [12, 0, 0, 12, 0, 0], width: 10 }]).hasUsableText,
    false
  );
});

test('findMatches finds literal case-insensitive matches safely', () => {
  const text = 'C++ pointers and C++ templates in (1) section.';
  assert.deepEqual(findMatches(text, 'c++'), [
    { start: 0, end: 3 },
    { start: 17, end: 20 },
  ]);
  assert.deepEqual(findMatches(text, '(1)'), [{ start: 34, end: 37 }]);
  assert.deepEqual(findMatches(text, ''), []);
});

test('buildCombinedText, buildMarkdownText, and buildExportFileName format study output cleanly', () => {
  const pages = [
    { pageNumber: 1, text: 'Page one notes', status: 'extracted' },
    { pageNumber: 2, text: '', status: 'no-text' },
    { pageNumber: 3, text: 'Page three notes', status: 'ocr' },
  ];
  const combined = buildCombinedText(pages, { includePageHeaders: true });
  assert.equal(combined, '--- Page 1 ---\n\nPage one notes\n\n--- Page 3 ---\n\nPage three notes');
  assert.equal(buildExportFileName('Lecture 04: Biology.pdf'), 'Lecture 04_ Biology-extracted.txt');
  assert.equal(buildExportFileName('Lecture 04: Biology.pdf', 'md'), 'Lecture 04_ Biology-extracted.md');

  const md = buildMarkdownText(pages, 'Lecture 04.pdf', { includePageHeaders: true });
  assert.match(md, /^# Lecture 04\n\n## Page 1\n\nPage one notes\n\n---\n\n## Page 3 \(OCR\)\n\nPage three notes\n$/);
});

test('computeTextStats counts words and characters accurately', () => {
  assert.deepEqual(computeTextStats(''), { words: 0, chars: 0 });
  assert.deepEqual(computeTextStats('   \n  '), { words: 0, chars: 0 });
  assert.deepEqual(computeTextStats('Study smarter today.'), { words: 3, chars: 20 });
});

test('OcrLanguageRegistry supports bundled English and custom local Hindi/Gujarati data', () => {
  const registry = new OcrLanguageRegistry();
  assert.equal(registry.isReady('eng'), true);
  assert.equal(registry.isReady('hin'), false);
  assert.equal(registry.isReady('guj'), false);

  const fakeData = new Uint8Array(2048).fill(1);
  registry.registerCustomData('hin', fakeData);
  assert.equal(registry.isReady('hin'), true);
  assert.deepEqual(registry.resolveWorkerLangArg('hin'), { code: 'hin', data: fakeData });

  registry.clearCustomData();
  assert.equal(registry.isReady('hin'), false);
});

test('hasPdfHeader and evaluateExtractionPermission validate PDF header and COPY flag', () => {
  const validBytes = new TextEncoder().encode('%PDF-1.7\n...');
  const invalidBytes = new TextEncoder().encode('PNG\r\nnot a pdf');
  assert.equal(hasPdfHeader(validBytes), true);
  assert.equal(hasPdfHeader(invalidBytes), false);

  assert.equal(evaluateExtractionPermission(null).canExtract, true);
  assert.equal(evaluateExtractionPermission([0x0010]).canExtract, true);
  assert.equal(evaluateExtractionPermission([0x0004]).canExtract, false);
});

test('toUserFriendlyMessage maps technical errors to readable explanations', () => {
  assert.match(
    toUserFriendlyMessage(new StudyExtractError('NEED_PASSWORD', 'This PDF is password-protected.')),
    /password-protected/i
  );
  assert.match(toUserFriendlyMessage({ name: 'InvalidPDFException', message: 'Invalid PDF structure' }), /corrupted/i);
  assert.match(toUserFriendlyMessage(new Error('Failed to fetch')), /access restrictions/i);
});
