import type { EditorSelection } from '../model/types'
import type { EditResult } from '../surface/input'
import { splitLines, type Line } from '../tokenize/lines'
import { tokenize } from '../tokenize'

const BULLET_RE = /^[-*+]\s+/
const ORDERED_RE = /^(\d+)([.)])\s+/

const INDENT_UNIT = '  ' // 2 spaces

/**
 * Line-level commands: indent/outdent and list continuation (SPEC §11.1).
 *
 * These are pure functions operating on `(text, selection)` → `EditResult`,
 * consistent with `handleInput` in `surface/input.ts`.
 */

/** True if `pos` falls inside a fenced code-block token. */
function isInCodeBlock(text: string, pos: number): boolean {
  const blocks = tokenize(text)
  for (const block of blocks) {
    if (block.type === 'code-block' && pos >= block.start && pos <= block.end) {
      return true
    }
  }
  return false
}

/** Lines that overlap with the [start, end) selection range. */
function coveredLines(lines: Line[], start: number, end: number): Line[] {
  const collapsed = start === end
  return lines.filter((line) => {
    if (collapsed) return line.start <= start && line.end >= start
    return line.start < end && line.end > start
  })
}

/** Indent the current line(s) by one level (Tab). */
export function indentLine(text: string, sel: EditorSelection): EditResult {
  const lines = splitLines(text)
  const start = Math.min(sel.anchor, sel.head)
  const end = Math.max(sel.anchor, sel.head)

  const targetLines = coveredLines(lines, start, end)
  const lineStarts = targetLines.map((l) => l.start)

  // Insert indent at each line start, working backwards to preserve offsets.
  let newText = text
  for (let i = lineStarts.length - 1; i >= 0; i--) {
    const ls = lineStarts[i]!
    newText = newText.slice(0, ls) + INDENT_UNIT + newText.slice(ls)
  }

  // Shift each selection boundary by the number of indented line starts at or
  // before it.
  const adjustPos = (pos: number): number => {
    let delta = 0
    for (const ls of lineStarts) {
      if (ls <= pos) delta += INDENT_UNIT.length
    }
    return pos + delta
  }

  return {
    text: newText,
    selection: { anchor: adjustPos(sel.anchor), head: adjustPos(sel.head) },
  }
}

/** Outdent the current line(s) by one level (Shift+Tab). */
export function outdentLine(text: string, sel: EditorSelection): EditResult {
  const lines = splitLines(text)
  const start = Math.min(sel.anchor, sel.head)
  const end = Math.max(sel.anchor, sel.head)

  const targetLines = coveredLines(lines, start, end)

  // Collect (position, removalLength) for each line that has leading whitespace.
  const removals: { pos: number; len: number }[] = []
  for (const line of targetLines) {
    const lt = line.text
    let removeLen = 0
    if (lt.startsWith('\t')) {
      removeLen = 1
    } else if (lt.startsWith(INDENT_UNIT)) {
      removeLen = INDENT_UNIT.length
    } else if (lt.startsWith(' ')) {
      removeLen = 1
    }
    if (removeLen > 0) removals.push({ pos: line.start, len: removeLen })
  }

  // Apply removals from end to beginning to preserve earlier offsets.
  let newText = text
  for (let i = removals.length - 1; i >= 0; i--) {
    const { pos, len } = removals[i]!
    newText = newText.slice(0, pos) + newText.slice(pos + len)
  }

  // Shift positions back for each removal.
  const adjustPos = (pos: number): number => {
    let delta = 0
    for (const { pos: rPos, len } of removals) {
      if (rPos + len <= pos) {
        delta += len
      } else if (rPos < pos) {
        // Position is within the removed range — clamp to the line start.
        delta += pos - rPos
      }
    }
    return Math.max(0, pos - delta)
  }

  return {
    text: newText,
    selection: { anchor: adjustPos(sel.anchor), head: adjustPos(sel.head) },
  }
}

/** Compute the next list marker (increments ordered lists, repeats bullets). */
function nextMarker(marker: string): string {
  const orderedMatch = marker.match(ORDERED_RE)
  if (orderedMatch) {
    const num = parseInt(orderedMatch[1]!, 10) + 1
    return `${num}${orderedMatch[2]} `
  }
  return marker
}

/**
 * Handle Enter inside a list item.
 *
 * - If the item has content: create a new item with the appropriate marker.
 * - If the item is empty (just the marker): exit the list (remove the marker).
 * - If not in a list (or inside a code block): return `null` so the caller
 *   falls through to the default `\n` insertion.
 */
export function continueList(text: string, sel: EditorSelection): EditResult | null {
  const pos = Math.min(sel.anchor, sel.head)

  // Don't continue lists inside code blocks.
  if (isInCodeBlock(text, pos)) return null

  const lines = splitLines(text)

  // Find the current line.
  let currentLine: Line | null = null
  for (const line of lines) {
    if (line.start <= pos && line.end >= pos) {
      currentLine = line
      break
    }
  }
  if (!currentLine) return null

  const lineText = currentLine.text
  const bulletMatch = lineText.match(BULLET_RE)
  const orderedMatch = lineText.match(ORDERED_RE)

  if (!bulletMatch && !orderedMatch) return null

  const marker = bulletMatch ? bulletMatch[0] : orderedMatch![0]
  const contentStart = currentLine.start + marker.length
  const content = lineText.slice(marker.length)

  // Only continue the list if the cursor is at or past the content area.
  if (pos < contentStart) return null

  // Empty item: exit the list by removing the marker.
  if (content.trim().length === 0) {
    const newText = text.slice(0, currentLine.start) + text.slice(currentLine.start + marker.length)
    const cursor = currentLine.start
    return { text: newText, selection: { anchor: cursor, head: cursor } }
  }

  // Continue the list: insert \n + next marker (replacing any selection).
  const insert = '\n' + nextMarker(marker)
  const start = Math.min(sel.anchor, sel.head)
  const end = Math.max(sel.anchor, sel.head)
  const newText = text.slice(0, start) + insert + text.slice(end)
  const caret = start + insert.length
  return { text: newText, selection: { anchor: caret, head: caret } }
}

// --- Block-level toggle commands -----------------------------------------

const HEADING_RE = /^(#{1,6})\s?/
const BLOCKQUOTE_PREFIX_RE = /^>{1,}\s?/

/** Find the line containing the cursor position. */
function findCurrentLine(text: string, pos: number): { line: Line; lines: Line[] } | null {
  const lines = splitLines(text)
  for (const line of lines) {
    if (line.start <= pos && line.end >= pos) return { line, lines }
  }
  return null
}

/** Adjust a position after a prefix change on its line. */
function adjustAfterPrefixChange(
  pos: number,
  lineStart: number,
  oldPrefixLen: number,
  newPrefixLen: number,
): number {
  if (pos < lineStart) return pos
  if (pos <= lineStart + oldPrefixLen) return lineStart + newPrefixLen
  return pos + (newPrefixLen - oldPrefixLen)
}

/**
 * Toggle a heading marker at the cursor's line.
 *
 * - If the line is already the target level, remove the heading marker.
 * - If it's a different level (or not a heading), set the target level,
 *   replacing any existing block marker (bullet, ordered, quote).
 */
export function toggleHeading(text: string, sel: EditorSelection, level: number): EditResult {
  const pos = Math.min(sel.anchor, sel.head)
  const ctx = findCurrentLine(text, pos)
  if (!ctx) return { text, selection: sel }

  const { line } = ctx
  const headingMatch = line.text.match(HEADING_RE)
  const oldLevel = headingMatch ? headingMatch[1]!.length : 0

  // Strip any existing block marker.
  let oldMarker = ''
  if (headingMatch) oldMarker = headingMatch[0]
  else {
    const bulletMatch = line.text.match(BULLET_RE)
    const orderedMatch = line.text.match(ORDERED_RE)
    const quoteMatch = line.text.match(BLOCKQUOTE_PREFIX_RE)
    if (bulletMatch) oldMarker = bulletMatch[0]
    else if (orderedMatch) oldMarker = orderedMatch[0]
    else if (quoteMatch) oldMarker = quoteMatch[0]
  }

  // Same level → remove. Different level or not a heading → set.
  const newMarker = oldLevel === level ? '' : '#'.repeat(level) + ' '
  const newText =
    text.slice(0, line.start) + newMarker + line.text.slice(oldMarker.length) + text.slice(line.end)

  const adjust = (p: number): number =>
    adjustAfterPrefixChange(p, line.start, oldMarker.length, newMarker.length)

  return {
    text: newText,
    selection: { anchor: adjust(sel.anchor), head: adjust(sel.head) },
  }
}

/** Toggle a bullet list marker (`- `) at the cursor's line. */
export function toggleBulletList(text: string, sel: EditorSelection): EditResult {
  const pos = Math.min(sel.anchor, sel.head)
  const ctx = findCurrentLine(text, pos)
  if (!ctx) return { text, selection: sel }

  const { line } = ctx
  const bulletMatch = line.text.match(BULLET_RE)
  const orderedMatch = line.text.match(ORDERED_RE)
  const headingMatch = line.text.match(HEADING_RE)
  const quoteMatch = line.text.match(BLOCKQUOTE_PREFIX_RE)

  // Strip any existing block marker.
  let oldMarker = ''
  if (bulletMatch) oldMarker = bulletMatch[0]
  else if (orderedMatch) oldMarker = orderedMatch[0]
  else if (headingMatch) oldMarker = headingMatch[0]
  else if (quoteMatch) oldMarker = quoteMatch[0]

  // If already a bullet, remove it. Otherwise add `- `.
  const newMarker = bulletMatch ? '' : '- '
  const content = line.text.slice(oldMarker.length)
  const newText = text.slice(0, line.start) + newMarker + content + text.slice(line.end)

  const adjust = (p: number): number =>
    adjustAfterPrefixChange(p, line.start, oldMarker.length, newMarker.length)

  return {
    text: newText,
    selection: { anchor: adjust(sel.anchor), head: adjust(sel.head) },
  }
}

/** Toggle an ordered list marker (`1. `) at the cursor's line. */
export function toggleOrderedList(text: string, sel: EditorSelection): EditResult {
  const pos = Math.min(sel.anchor, sel.head)
  const ctx = findCurrentLine(text, pos)
  if (!ctx) return { text, selection: sel }

  const { line } = ctx
  const bulletMatch = line.text.match(BULLET_RE)
  const orderedMatch = line.text.match(ORDERED_RE)
  const headingMatch = line.text.match(HEADING_RE)
  const quoteMatch = line.text.match(BLOCKQUOTE_PREFIX_RE)

  let oldMarker = ''
  if (orderedMatch) oldMarker = orderedMatch[0]
  else if (bulletMatch) oldMarker = bulletMatch[0]
  else if (headingMatch) oldMarker = headingMatch[0]
  else if (quoteMatch) oldMarker = quoteMatch[0]

  // If already ordered, remove it. Otherwise add `1. `.
  const newMarker = orderedMatch ? '' : '1. '
  const content = line.text.slice(oldMarker.length)
  const newText = text.slice(0, line.start) + newMarker + content + text.slice(line.end)

  const adjust = (p: number): number =>
    adjustAfterPrefixChange(p, line.start, oldMarker.length, newMarker.length)

  return {
    text: newText,
    selection: { anchor: adjust(sel.anchor), head: adjust(sel.head) },
  }
}

/** Toggle a blockquote marker (`> `) at the cursor's line. */
export function toggleBlockquote(text: string, sel: EditorSelection): EditResult {
  const pos = Math.min(sel.anchor, sel.head)
  const ctx = findCurrentLine(text, pos)
  if (!ctx) return { text, selection: sel }

  const { line } = ctx
  const quoteMatch = line.text.match(BLOCKQUOTE_PREFIX_RE)
  const bulletMatch = line.text.match(BULLET_RE)
  const orderedMatch = line.text.match(ORDERED_RE)
  const headingMatch = line.text.match(HEADING_RE)

  let oldMarker = ''
  if (quoteMatch) oldMarker = quoteMatch[0]
  else if (bulletMatch) oldMarker = bulletMatch[0]
  else if (orderedMatch) oldMarker = orderedMatch[0]
  else if (headingMatch) oldMarker = headingMatch[0]

  // If already a quote, remove it. Otherwise add `> `.
  const newMarker = quoteMatch ? '' : '> '
  const content = line.text.slice(oldMarker.length)
  const newText = text.slice(0, line.start) + newMarker + content + text.slice(line.end)

  const adjust = (p: number): number =>
    adjustAfterPrefixChange(p, line.start, oldMarker.length, newMarker.length)

  return {
    text: newText,
    selection: { anchor: adjust(sel.anchor), head: adjust(sel.head) },
  }
}
