import type { Token, TokenType } from '../model/types'
import { isBlankLine, splitLines, type Line } from './lines'

// --- Regex patterns for block-level constructs --------------------------

const HEADING_RE = /^(#{1,6})(?:\s|$)/
const HR_RE = /^(?:\*{3,}|-{3,}|_{3,})\s*$/
const BLOCKQUOTE_RE = /^>{1,}\s?/
const BULLET_RE = /^[-*+]\s+/
const ORDERED_RE = /^\d+[.)]\s+/
const FENCE_RE = /^(`{3,})(.*)$/

// --- Block tokenizer ----------------------------------------------------

/**
 * Tokenize text into block-level tokens.
 *
 * Every token carries accurate `[start, end)` source offsets. Gaps between
 * tokens (inter-block whitespace, blank lines) are intentionally left
 * uncovered — the renderer fills them with bare text nodes.
 *
 * Never throws (SPEC §5.3); unrecognised lines become `paragraph`.
 */
export function tokenizeBlocks(text: string): Token[] {
  const lines = splitLines(text)
  const tokens: Token[] = []

  let i = 0
  let paraStart = -1
  let paraEnd = -1

  const flushParagraph = (): void => {
    if (paraStart >= 0) {
      tokens.push({ type: 'paragraph', start: paraStart, end: paraEnd })
      paraStart = -1
      paraEnd = -1
    }
  }

  while (i < lines.length) {
    const line = lines[i]!

    // --- Fenced code block (multi-line) --------------------------------
    const fence = matchFence(line)
    if (fence !== null) {
      flushParagraph()
      const start = line.start
      const fenceMarker = fence
      i++

      // Consume lines until closing fence or EOF
      let end = start + line.text.length
      while (i < lines.length) {
        const inner = lines[i]!
        if (FENCE_RE.test(inner.text) && inner.text.startsWith(fenceMarker)) {
          end = inner.end
          i++
          break
        }
        // Extend to include the \n between previous line and this one
        end = inner.end
        i++
      }

      tokens.push({ type: 'code-block', start, end, marker: fenceMarker })
      continue
    }

    // --- Blank line (separator) ----------------------------------------
    if (isBlankLine(line)) {
      flushParagraph()
      i++
      continue
    }

    // --- Single-line block constructs ----------------------------------
    const single = matchSingleLineBlock(line)
    if (single !== null) {
      flushParagraph()
      tokens.push(single)
      i++
      continue
    }

    // --- Paragraph line (accumulate) -----------------------------------
    if (paraStart < 0) paraStart = line.start
    paraEnd = line.end
    i++
  }

  flushParagraph()
  return tokens
}

// --- Matchers -----------------------------------------------------------

function matchFence(line: Line): string | null {
  const m = line.text.match(FENCE_RE)
  if (!m) return null
  return m[1]! // the backtick run, e.g. "```"
}

function matchSingleLineBlock(line: Line): Token | null {
  const text = line.text

  // Heading: # to ######, followed by space or EOL
  const heading = text.match(HEADING_RE)
  if (heading) {
    return {
      type: 'heading',
      start: line.start,
      end: line.end,
      level: heading[1]!.length,
      marker: heading[1]!,
    }
  }

  // Horizontal rule: ---, ***, ___  (3+ same chars)
  if (HR_RE.test(text)) {
    return { type: 'hr', start: line.start, end: line.end, marker: text.trim() }
  }

  // Blockquote: >
  if (BLOCKQUOTE_RE.test(text)) {
    return { type: 'blockquote', start: line.start, end: line.end }
  }

  // Bullet list item: -, *, +
  if (BULLET_RE.test(text)) {
    return {
      type: 'list-item',
      start: line.start,
      end: line.end,
      marker: text.match(BULLET_RE)![0],
    }
  }

  // Ordered list item: 1. or 1)
  if (ORDERED_RE.test(text)) {
    return {
      type: 'list-item',
      start: line.start,
      end: line.end,
      marker: text.match(ORDERED_RE)![0],
      level: 0,
    }
  }

  return null
}

/** Block types that can contain inline marks (used by the inline tokenizer). */
export function canHaveInline(type: TokenType): boolean {
  return (
    type === 'paragraph' ||
    type === 'heading' ||
    type === 'list-item' ||
    type === 'blockquote'
  )
}
