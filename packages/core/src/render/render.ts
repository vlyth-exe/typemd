import type { Decoration, Token } from '../model/types'
import { isBlockLevel } from '../decorate/decorator'
import { PositionMap, type MapEntry } from '../position/map'

/**
 * Decoration-aware renderer: rebuilds the editor DOM from block tokens +
 * decorations.
 *
 * Phase 3 renders markdown as **rich text** — markers are hidden in
 * `display:none` spans, content is wrapped in semantic inline elements
 * (`<strong>`, `<em>`, `<code>`, `<a>`), and block containers carry
 * `data-block` / `data-level` attributes for CSS styling.
 *
 * Hidden characters are still in the DOM (inside hidden spans) so the
 * PositionMap can map them via `domToPos` if the browser ever references
 * them. They are marked `selectable: false` so `posToDom` skips them.
 *
 * Zero-width sentinel text nodes are inserted at decoration seams where no
 * selectable text is adjacent, giving the cursor a legal anchor point
 * (SPEC §7.3).
 *
 * The inner container uses `white-space: pre-wrap` so `\n` characters
 * render as line breaks without double-counting block boundaries.
 *
 * Returns the PositionMap built alongside the DOM. (SPEC §8.1, §8.3, §9)
 */
export function renderToDom(
  inner: HTMLElement,
  text: string,
  blocks: Token[],
  decorations: Decoration[],
): PositionMap {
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
    inner.appendChild(span)

    renderBlockContent(span, text, block, decorations, entries)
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

// --- Block content rendering --------------------------------------------

/**
 * Render a block's content: markers (hidden), inline decorations, and
 * plain-text gaps. Inserts sentinels at hidden-range seams where no
 * selectable text is adjacent.
 */
function renderBlockContent(
  container: HTMLElement,
  text: string,
  block: Token,
  decorations: Decoration[],
  entries: MapEntry[],
): void {
  // Inline decorations within this block (exclude block-level kinds).
  const decos = decorations
    .filter((d) => d.start >= block.start && d.end <= block.end && !isBlockLevel(d.kind))
    .sort((a, b) => a.start - b.start)

  // If the block starts with a hidden range, insert a sentinel at block start.
  if (decos.length > 0 && decos[0]!.kind === 'hide' && decos[0]!.start === block.start) {
    insertSentinel(container, block.start, entries)
  }

  let pos = block.start

  for (let i = 0; i < decos.length; i++) {
    const deco = decos[i]!

    // Plain-text gap before this decoration.
    if (deco.start > pos) {
      appendTextNode(container, text, pos, deco.start, entries)
    }

    if (deco.kind === 'hide') {
      appendHidden(container, text, deco.start, deco.end, entries)

      // Check if we need a sentinel after this hidden range.
      const next = decos[i + 1]
      const hasNextText = next && next.kind !== 'hide'
      const hasNextGap = next ? next.start > deco.end : deco.end < block.end
      if (!hasNextText && !hasNextGap) {
        // No selectable text follows → sentinel needed.
        insertSentinel(container, deco.end, entries)
      } else if (next && next.kind === 'hide' && next.start === deco.end) {
        // Consecutive hidden ranges → sentinel between them.
        insertSentinel(container, deco.end, entries)
      }
    } else {
      renderStyled(container, text, deco, entries)
    }

    pos = deco.end
  }

  // Trailing plain text.
  if (pos < block.end) {
    appendTextNode(container, text, pos, block.end, entries)
  } else if (decos.length > 0 && decos[decos.length - 1]!.kind === 'hide') {
    // Block ends with a hidden range → sentinel needed at block end.
    insertSentinel(container, block.end, entries)
  }
}

/** Render a styled inline decoration (bold, italic, mono, link, dim). */
function renderStyled(
  parent: HTMLElement,
  text: string,
  deco: Decoration,
  entries: MapEntry[],
): void {
  let el: HTMLElement
  switch (deco.kind) {
    case 'bold':
      el = document.createElement('strong')
      break
    case 'italic':
      el = document.createElement('em')
      break
    case 'mono':
      el = document.createElement('code')
      break
    case 'link': {
      const a = document.createElement('a')
      if (deco.meta) a.setAttribute('href', deco.meta)
      el = a
      break
    }
    case 'dim':
      el = document.createElement('span')
      el.className = 'typemd-dim'
      break
    default:
      // Unknown inline kind — render as plain text.
      appendTextNode(parent, text, deco.start, deco.end, entries)
      return
  }

  parent.appendChild(el)
  appendTextNode(el, text, deco.start, deco.end, entries)
}

// --- Helpers -------------------------------------------------------------

/** Append a bare text node for text.slice(from, to) and record its entry. */
function appendTextNode(
  parent: HTMLElement,
  text: string,
  from: number,
  to: number,
  entries: MapEntry[],
): void {
  const content = text.slice(from, to)
  const node = document.createTextNode(content)
  parent.appendChild(node)
  entries.push({ pos: from, node, length: content.length, selectable: true })
}

/** Append a hidden span containing text.slice(from, to). Non-selectable. */
function appendHidden(
  parent: HTMLElement,
  text: string,
  from: number,
  to: number,
  entries: MapEntry[],
): void {
  const content = text.slice(from, to)
  const span = document.createElement('span')
  span.className = 'typemd-hidden'
  span.setAttribute('aria-hidden', 'true')
  const node = document.createTextNode(content)
  span.appendChild(node)
  parent.appendChild(span)
  entries.push({ pos: from, node, length: content.length, selectable: false })
}

/** Insert a zero-width text node as a selectable cursor anchor. */
function insertSentinel(parent: HTMLElement, pos: number, entries: MapEntry[]): void {
  const sentinel = document.createTextNode('')
  parent.appendChild(sentinel)
  entries.push({ pos, node: sentinel, length: 0, selectable: true })
}
