import type { Token } from '../model/types'

/**
 * Tokenize inline marks within a region [start, end) of the source text.
 *
 * Produces a flat list of tokens (no nesting in Phase 2). Every token carries
 * offsets relative to the full source text. Unmatched markers become `text`.
 *
 * CommonMark compliance is deferred to Phase 8 (markdown-it); this hand-written
 * scanner covers the common cases: strong, em, inline code, links, images.
 *
 * @param text  the full source text
 * @param start offset where inline scanning begins
 * @param end   offset where inline scanning ends (exclusive)
 */
export function tokenizeInline(text: string, start: number, end: number): Token[] {
  const tokens: Token[] = []
  let pos = start
  let textStart = start

  while (pos < end) {
    const match = matchInlineAt(text, pos, end)
    if (match) {
      if (pos > textStart) {
        tokens.push({ type: 'text', start: textStart, end: pos })
      }
      tokens.push(match)
      pos = match.end
      textStart = pos
    } else {
      pos++
    }
  }

  if (textStart < end) {
    tokens.push({ type: 'text', start: textStart, end })
  }

  return tokens
}

// --- Single-position matchers ------------------------------------------

function matchInlineAt(text: string, pos: number, end: number): Token | null {
  const ch = text.charAt(pos)

  // 1. Inline code: `...`  (highest precedence — no formatting inside)
  if (ch === '`') {
    const close = text.indexOf('`', pos + 1)
    if (close !== -1 && close < end) {
      return { type: 'code-inline', start: pos, end: close + 1 }
    }
  }

  // 2. Image: ![alt](url)
  if (ch === '!' && text.charAt(pos + 1) === '[') {
    const link = matchLink(text, pos + 1, end)
    if (link) {
      return { type: 'image', start: pos, end: link.end }
    }
  }

  // 3. Link: [text](url)
  if (ch === '[') {
    const link = matchLink(text, pos, end)
    if (link) return link
  }

  // 4. Strong: **...** or __...__
  const pair = text.slice(pos, pos + 2)
  if (pair === '**' || pair === '__') {
    const close = text.indexOf(pair, pos + 2)
    if (close !== -1 && close + 2 <= end) {
      return { type: 'strong', start: pos, end: close + 2, marker: pair }
    }
  }

  // 5. Emphasis: *...* or _..._
  if (ch === '*' && text.charAt(pos + 1) !== '*') {
    const close = findEmClose(text, pos + 1, end, '*')
    if (close !== -1) {
      return { type: 'em', start: pos, end: close + 1, marker: '*' }
    }
  }
  if (ch === '_' && text.charAt(pos + 1) !== '_') {
    const close = findEmClose(text, pos + 1, end, '_')
    if (close !== -1) {
      return { type: 'em', start: pos, end: close + 1, marker: '_' }
    }
  }

  return null
}

/** Find the closing single-asterisk/underscore, skipping double markers. */
function findEmClose(
  text: string,
  from: number,
  end: number,
  marker: string,
): number {
  for (let i = from; i < end; i++) {
    if (text.charAt(i) === marker) {
      if (text.charAt(i + 1) !== marker) {
        return i
      }
      i++ // skip the second char of **
    }
  }
  return -1
}

/** Match [text](url) starting at the `[`. */
function matchLink(text: string, pos: number, end: number): Token | null {
  // pos points to '['
  const closeBracket = text.indexOf(']', pos + 1)
  if (closeBracket === -1 || closeBracket >= end) return null
  if (text.charAt(closeBracket + 1) !== '(') return null
  const closeParen = text.indexOf(')', closeBracket + 2)
  if (closeParen === -1 || closeParen >= end) return null
  return { type: 'link', start: pos, end: closeParen + 1 }
}
