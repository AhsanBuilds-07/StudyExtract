/**
 * Extracted Text Search & Safe Highlighting Module
 */

/**
 * Finds all case-insensitive literal match intervals [start, end) in text.
 * Uses indexOf rather than RegExp to prevent ReDoS or regex-escape bugs.
 *
 * @param {string} text
 * @param {string} query
 * @returns {Array<{ start: number, end: number }>}
 */
export function findMatches(text, query) {
  if (!text || !query) return [];
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const haystack = text.toLowerCase();
  const matches = [];
  let fromIndex = 0;

  while (fromIndex <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, fromIndex);
    if (idx === -1) break;
    matches.push({ start: idx, end: idx + needle.length });
    fromIndex = idx + needle.length;
  }

  return matches;
}

/**
 * Appends text into a DOM container, wrapping matches in <mark class="se-match">
 * safely via text nodes (zero innerHTML injection).
 *
 * @param {HTMLElement} container
 * @param {string} text
 * @param {string} query
 * @param {number} globalStartOffset
 * @param {number} activeGlobalMatchIndex
 * @returns {{ matchElements: HTMLElement[], nextGlobalOffset: number }}
 */
export function appendHighlightedText(
  container,
  text,
  query,
  globalStartOffset = 0,
  activeGlobalMatchIndex = -1
) {
  const matches = findMatches(text, query);
  const matchElements = [];

  if (matches.length === 0) {
    container.appendChild(document.createTextNode(text));
    return { matchElements, nextGlobalOffset: globalStartOffset };
  }

  let cursor = 0;
  let globalIdx = globalStartOffset;

  for (const m of matches) {
    if (m.start > cursor) {
      container.appendChild(document.createTextNode(text.slice(cursor, m.start)));
    }
    const mark = document.createElement('mark');
    mark.className = 'se-match';
    if (globalIdx === activeGlobalMatchIndex) {
      mark.classList.add('is-active');
    }
    mark.textContent = text.slice(m.start, m.end);
    container.appendChild(mark);
    matchElements.push(mark);

    cursor = m.end;
    globalIdx += 1;
  }

  if (cursor < text.length) {
    container.appendChild(document.createTextNode(text.slice(cursor)));
  }

  return { matchElements, nextGlobalOffset: globalIdx };
}
