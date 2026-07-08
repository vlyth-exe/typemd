import type { Decoration, DecorationKind, EditorSelection, Token } from '../model/types'

/**
 * Convert a token tree (blocks + inline children) into a flat list of
 * decorations.
 *
 * When `selection` is provided, tokens on the cursor's line produce `dim`
 * decorations (visible but faint) instead of `hide` (invisible) for their
 * marker characters. This is the reveal-on-focus mechanic: the user can
 * always see the raw syntax of the line they're editing. (SPEC §9.1–9.2)
 *
 * All decorations carry `revealOnFocus: true` for forward-compatibility with
 * Phase 4's per-token selection-aware logic.
 */
export function decorate(blocks: Token[], text: string, selection?: EditorSelection): Decoration[] {
  const decorations: Decoration[] = []

  // Compute the line range that the cursor (or selection) occupies.
  const lineRange = selection ? getSelectionLineRange(text, selection) : null

  for (const block of blocks) {
    const blockFocused = lineRange ? isOnLine(block, lineRange) : false
    decorations.push(...decorateBlock(block, text, blockFocused))

    if (block.children) {
      for (const child of block.children) {
        const childFocused = lineRange ? isOnLine(child, lineRange) : false
        decorations.push(...decorateInline(child, text, childFocused))
      }
    }
  }

  return decorations
}

/** Whether a decoration kind is block-level (implicit in the container). */
export function isBlockLevel(kind: DecorationKind): boolean {
  return kind === 'block-heading' || kind === 'code-block' || kind === 'quote'
}

// --- Line / focus helpers ------------------------------------------------

/** Find the [start, end) of the line containing `pos` (excluding `\n`). */
function getLineBounds(text: string, pos: number): { start: number; end: number } {
  let start = pos
  while (start > 0 && text.charAt(start - 1) !== '\n') start--
  let end = pos
  while (end < text.length && text.charAt(end) !== '\n') end++
  return { start, end }
}

/** Get the combined line range covering both anchor and head. */
function getSelectionLineRange(
  text: string,
  selection: EditorSelection,
): { start: number; end: number } {
  const a = getLineBounds(text, selection.anchor)
  const b = getLineBounds(text, selection.head)
  return { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end) }
}

/** Whether a token's range overlaps with a line range. */
function isOnLine(token: Token, line: { start: number; end: number }): boolean {
  return token.start < line.end && token.end > line.start
}

// --- Block-level decoration ---------------------------------------------

function decorateBlock(block: Token, text: string, focused: boolean): Decoration[] {
  switch (block.type) {
    case 'heading':
      return decorateHeading(block, text, focused)
    case 'code-block':
      return decorateCodeBlock(block, text, focused)
    case 'blockquote':
      return decorateBlockquote(block, text, focused)
    case 'list-item':
      return decorateListItem(block, focused)
    case 'hr':
      return [] // styled purely via CSS; no decorations needed
    default:
      return [] // paragraph, text — inline children handle it
  }
}

function decorateHeading(block: Token, text: string, focused: boolean): Decoration[] {
  const level = block.level ?? 1
  const markerLen = level // the # run
  // Check for a space (or tab) after the #'s
  const afterMarker = text.charAt(block.start + markerLen)
  const spaceLen = afterMarker === ' ' || afterMarker === '\t' ? 1 : 0
  const contentStart = block.start + markerLen + spaceLen

  const markerKind: DecorationKind = focused ? 'dim' : 'hide'
  return [
    { kind: markerKind, start: block.start, end: contentStart, revealOnFocus: true },
    { kind: 'block-heading', start: contentStart, end: block.end, revealOnFocus: true },
  ]
}

function decorateCodeBlock(block: Token, text: string, focused: boolean): Decoration[] {
  const firstNewline = text.indexOf('\n', block.start)

  // Single-line or no closing fence — don't hide anything.
  if (firstNewline === -1 || firstNewline >= block.end) {
    return [{ kind: 'code-block', start: block.start, end: block.end, revealOnFocus: true }]
  }

  const lastNewline = text.lastIndexOf('\n', block.end - 1)

  if (lastNewline <= firstNewline) {
    // No closing fence line
    return [{ kind: 'code-block', start: block.start, end: block.end, revealOnFocus: true }]
  }

  const markerKind: DecorationKind = focused ? 'dim' : 'hide'
  return [
    // Include the trailing \n with the opening fence so it doesn't
    // create a blank line at the top of the code content.
    { kind: markerKind, start: block.start, end: firstNewline + 1, revealOnFocus: true },
    {
      kind: 'code-block',
      start: firstNewline + 1,
      end: lastNewline,
      revealOnFocus: true,
    },
    // Include the leading \n with the closing fence for the same reason.
    { kind: markerKind, start: lastNewline, end: block.end, revealOnFocus: true },
  ]
}

function decorateBlockquote(block: Token, text: string, focused: boolean): Decoration[] {
  const match = text.slice(block.start, block.end).match(/^>{1,}\s?/)
  const markerLen = match ? match[0].length : 0

  if (markerLen === 0) {
    return [{ kind: 'quote', start: block.start, end: block.end, revealOnFocus: true }]
  }

  const markerKind: DecorationKind = focused ? 'dim' : 'hide'
  return [
    { kind: markerKind, start: block.start, end: block.start + markerLen, revealOnFocus: true },
    {
      kind: 'quote',
      start: block.start + markerLen,
      end: block.end,
      revealOnFocus: true,
    },
  ]
}

function decorateListItem(block: Token, focused: boolean): Decoration[] {
  const markerLen = block.marker?.length ?? 0
  if (markerLen === 0) return []

  const markerKind: DecorationKind = focused ? 'dim' : 'hide'
  return [
    { kind: markerKind, start: block.start, end: block.start + markerLen, revealOnFocus: true },
  ]
}

// --- Inline decoration ---------------------------------------------------

function decorateInline(token: Token, text: string, focused: boolean): Decoration[] {
  switch (token.type) {
    case 'strong':
      return decorateDelimited(token, 'bold', text, focused)
    case 'em':
      return decorateDelimited(token, 'italic', text, focused)
    case 'code-inline':
      return decorateDelimited(token, 'mono', text, focused)
    case 'link':
      return decorateLink(token, text, 0, focused)
    case 'image':
      return decorateLink(token, text, 1, focused) // skip the leading `!`
    default:
      return []
  }
}

/**
 * Decorate a token delimited by symmetric markers (strong, em, code-inline).
 * The marker length is `token.marker.length` (e.g. 2 for `**`, 1 for `*` or `` ` ``).
 */
function decorateDelimited(
  token: Token,
  kind: DecorationKind,
  text: string,
  focused: boolean,
): Decoration[] {
  const marker = token.marker ?? guessMarker(token.type, text, token.start)
  const markerLen = marker.length
  if (markerLen === 0 || token.end - token.start < markerLen * 2) return []

  const contentStart = token.start + markerLen
  const contentEnd = token.end - markerLen

  if (contentEnd <= contentStart) return []

  const markerKind: DecorationKind = focused ? 'dim' : 'hide'
  return [
    { kind: markerKind, start: token.start, end: contentStart, revealOnFocus: true },
    { kind, start: contentStart, end: contentEnd, revealOnFocus: true },
    { kind: markerKind, start: contentEnd, end: token.end, revealOnFocus: true },
  ]
}

/** Decorate a link/image token: hide brackets and URL, style the text. */
function decorateLink(
  token: Token,
  text: string,
  prefixLen: number,
  focused: boolean,
): Decoration[] {
  const start = token.start + prefixLen // skip `!` for images
  const closeBracket = text.indexOf(']', start + 1)

  if (closeBracket === -1 || closeBracket >= token.end) return []

  const urlStart = closeBracket + 2 // skip `](`
  const urlEnd = token.end - 1 // before `)`
  const url = text.slice(urlStart, urlEnd)

  const markerKind: DecorationKind = focused ? 'dim' : 'hide'
  return [
    { kind: markerKind, start: token.start, end: start + 1, revealOnFocus: true }, // `[` or `![`
    {
      kind: 'link',
      start: start + 1,
      end: closeBracket,
      revealOnFocus: true,
      meta: url,
    },
    { kind: markerKind, start: closeBracket, end: token.end, revealOnFocus: true }, // `](url)`
  ]
}

/** Fallback marker guess for tokens missing the `marker` field. */
function guessMarker(type: string, text: string, pos: number): string {
  if (type === 'code-inline') return '`'
  const pair = text.slice(pos, pos + 2)
  if (pair === '**' || pair === '__') return pair
  const single = text.charAt(pos)
  if (single === '*' || single === '_') return single
  return ''
}
