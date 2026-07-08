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
    const newText =
      text.slice(0, currentLine.start) + text.slice(currentLine.start + marker.length)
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
