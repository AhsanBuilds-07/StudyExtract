/**
 * PDF Text Extraction & Formatting Module
 *
 * Extracts text layer content via PDF.js and reconstructs readable lines
 * and paragraphs using item coordinates. Also detects scanned/empty text layers.
 */

const MIN_USABLE_CHARS = 5;

/**
 * Reconstructs readable text with line breaks and paragraph spacing from
 * PDF.js `getTextContent().items`.
 *
 * @param {Array<{ str?: string, transform?: number[], width?: number, height?: number, hasEOL?: boolean }>} items
 * @param {{ preserveParagraphs?: boolean }} [options]
 * @returns {{ text: string, hasUsableText: boolean, charCount: number }}
 */
export function formatTextItems(items, options = {}) {
  const preserveParagraphs = options.preserveParagraphs !== false;
  if (!Array.isArray(items) || items.length === 0) {
    return { text: '', hasUsableText: false, charCount: 0 };
  }

  // Collect positioned fragments
  const fragments = [];
  for (const item of items) {
    if (!item || typeof item.str !== 'string') continue;
    const raw = item.str;
    const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
    const x = Number.isFinite(transform[4]) ? transform[4] : 0;
    const y = Number.isFinite(transform[5]) ? transform[5] : 0;
    const fontHeight = Math.abs(transform[3]) || Math.abs(item.height) || 12;
    const width = Number.isFinite(item.width) ? item.width : raw.length * fontHeight * 0.45;

    if (raw.length === 0 && !item.hasEOL) continue;
    fragments.push({
      str: raw,
      x,
      y,
      width,
      fontHeight,
      hasEOL: Boolean(item.hasEOL),
    });
  }

  if (fragments.length === 0) {
    return { text: '', hasUsableText: false, charCount: 0 };
  }

  // Sort top-to-bottom (descending Y), then left-to-right (ascending X)
  fragments.sort((a, b) => {
    const lineTol = Math.max(2, Math.min(a.fontHeight, b.fontHeight) * 0.45);
    if (Math.abs(a.y - b.y) > lineTol) {
      return b.y - a.y;
    }
    return a.x - b.x;
  });

  // Group fragments into visual lines
  const lines = [];
  let currentLine = null;

  for (const frag of fragments) {
    if (!currentLine) {
      currentLine = {
        y: frag.y,
        fontHeight: frag.fontHeight,
        parts: [frag],
      };
      continue;
    }

    const tol = Math.max(2, Math.min(currentLine.fontHeight, frag.fontHeight) * 0.45);
    if (Math.abs(frag.y - currentLine.y) <= tol) {
      currentLine.parts.push(frag);
      currentLine.fontHeight = Math.max(currentLine.fontHeight, frag.fontHeight);
    } else {
      lines.push(currentLine);
      currentLine = {
        y: frag.y,
        fontHeight: frag.fontHeight,
        parts: [frag],
      };
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }

  // Build text string for each line, inserting spaces only where horizontal gap warrants it
  const renderedLines = lines.map((line) => {
    line.parts.sort((a, b) => a.x - b.x);
    let lineText = '';
    let prevEndX = null;

    for (const part of line.parts) {
      const piece = part.str;
      if (prevEndX !== null && piece.trim().length > 0 && lineText.length > 0) {
        const gap = part.x - prevEndX;
        const spaceThreshold = Math.max(1.5, part.fontHeight * 0.2);
        const endsWithSpace = /\s$/.test(lineText);
        const startsWithSpace = /^\s/.test(piece);
        if (gap > spaceThreshold && !endsWithSpace && !startsWithSpace) {
          lineText += ' ';
        }
      }
      lineText += piece;
      prevEndX = Math.max(prevEndX ?? -Infinity, part.x + part.width);
    }

    return {
      text: lineText.replace(/\s+$/g, ''),
      y: line.y,
      fontHeight: line.fontHeight,
    };
  }).filter((line) => line.text.trim().length > 0);

  if (renderedLines.length === 0) {
    return { text: '', hasUsableText: false, charCount: 0 };
  }

  // Estimate typical intra-paragraph line spacing (ignore large paragraph gaps)
  const lineGaps = [];
  const allPositiveGaps = [];
  for (let i = 1; i < renderedLines.length; i++) {
    const prev = renderedLines[i - 1];
    const curr = renderedLines[i];
    const dy = prev.y - curr.y;
    if (dy > 0) {
      allPositiveGaps.push(dy);
      const refHeight = Math.max(prev.fontHeight, curr.fontHeight);
      if (dy <= refHeight * 1.85) {
        lineGaps.push(dy);
      }
    }
  }
  const spacingPool = (lineGaps.length > 0 ? lineGaps : allPositiveGaps).sort((a, b) => a - b);
  const typicalLineSpacing =
    spacingPool.length > 0
      ? spacingPool[Math.floor(spacingPool.length / 2)]
      : renderedLines[0].fontHeight * 1.25;

  let output = renderedLines[0].text;
  for (let i = 1; i < renderedLines.length; i++) {
    const prev = renderedLines[i - 1];
    const curr = renderedLines[i];
    const dy = prev.y - curr.y;
    const minFont = Math.min(prev.fontHeight, curr.fontHeight);
    const threshold = Math.max(typicalLineSpacing * 1.45, minFont * 1.65);
    const isParagraphBreak = preserveParagraphs && dy > threshold;

    output += isParagraphBreak ? '\n\n' : '\n';
    output += curr.text;
  }

  const trimmed = output.trim();
  const nonWsCount = trimmed.replace(/\s+/g, '').length;

  return {
    text: trimmed,
    hasUsableText: nonWsCount >= MIN_USABLE_CHARS,
    charCount: nonWsCount,
  };
}

/**
 * Computes word and non-whitespace/total character statistics for extracted text.
 * @param {string} text
 * @returns {{ words: number, chars: number }}
 */
export function computeTextStats(text) {
  if (!text || typeof text !== 'string') {
    return { words: 0, chars: 0 };
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return { words: 0, chars: 0 };
  }
  const words = trimmed.split(/\s+/).length;
  return { words, chars: trimmed.length };
}

/**
 * Extracts text from a single page of a PdfEngine instance.
 * @param {import('./pdf-engine.js').PdfEngine} pdfEngine
 * @param {number} pageNumber
 * @param {{ preserveParagraphs?: boolean }} [options]
 */
export async function extractPageText(pdfEngine, pageNumber, options = {}) {
  const page = await pdfEngine.getPage(pageNumber);
  const textContent = await page.getTextContent({
    includeMarkedContent: false,
  });
  return formatTextItems(textContent.items, options);
}
