import type { Token } from '../model/types'
import { PositionMap, type MapEntry } from '../position/map'

/**
 * Naive renderer: rebuilds the editor DOM from block tokens.
 *
 * Phase 2 renders **raw markdown** — markers are visible, no styling, no
 * reveal-on-focus. The DOM is structured into `<span data-block="…">`
 * elements (inline, so they don't add block-level line breaks) with bare
 * text nodes for inter-block gaps. This guarantees every source character
 * is in a text node, so the PositionMap has complete coverage.
 *
 * The inner container uses `white-space: pre-wrap` so `\n` characters
 * render as line breaks without double-counting block boundaries.
 *
 * Returns the PositionMap built alongside the DOM. (SPEC §8.1, §8.3)
 */
export function renderToDom(
  inner: HTMLElement,
  text: string,
  blocks: Token[],
): PositionMap {
  // Clear existing content.
  inner.replaceChildren()

  const entries: MapEntry[] = []
  let cursor = 0

  for (const block of blocks) {
    // Gap before this block (inter-block whitespace, newlines).
    if (block.start > cursor) {
      appendTextNode(inner, text, cursor, block.start, entries)
    }

    // Block content wrapped in an inline <span>.
    const span = document.createElement('span')
    span.setAttribute('data-block', block.type)
    if (block.level !== undefined) {
      span.setAttribute('data-level', String(block.level))
    }
    const content = text.slice(block.start, block.end)
    const textNode = document.createTextNode(content)
    span.appendChild(textNode)
    inner.appendChild(span)
    entries.push({
      pos: block.start,
      node: textNode,
      length: content.length,
      selectable: true,
    })

    cursor = block.end
  }

  // Trailing gap (whitespace after the last block).
  if (cursor < text.length) {
    appendTextNode(inner, text, cursor, text.length, entries)
  }

  // Empty content: insert a <br> so the surface is focusable/clickable.
  if (entries.length === 0) {
    const br = document.createElement('br')
    inner.appendChild(br)
  }

  return new PositionMap(entries, inner)
}

/** Append a bare text node for text.slice(from, to) and record its entry. */
function appendTextNode(
  inner: HTMLElement,
  text: string,
  from: number,
  to: number,
  entries: MapEntry[],
): void {
  const content = text.slice(from, to)
  const node = document.createTextNode(content)
  inner.appendChild(node)
  entries.push({ pos: from, node, length: content.length, selectable: true })
}
