import type { EditorSelection } from '../model/types'
import type { EditResult } from '../surface/input'

/**
 * Inline format toggle commands (SPEC §11.1).
 *
 * These operate on the **raw text** — they insert or remove markdown markers
 * around the selection. The DOM is never touched directly; the edit flows
 * through the normal `applyResult` → `update` loop.
 */

/**
 * Toggle a marker pair (`**`, `*`, etc.) around the selection.
 *
 * - Collapsed cursor: insert an empty marker pair and place the caret between.
 * - Range with markers just outside the selection: remove them (unwrap).
 * - Range with markers inside the selection: remove them (unwrap).
 * - Range without markers: insert them (wrap).
 */
function toggleFormat(text: string, sel: EditorSelection, marker: string): EditResult {
  const start = Math.min(sel.anchor, sel.head)
  const end = Math.max(sel.anchor, sel.head)
  const reversed = sel.anchor > sel.head

  // Collapsed: insert empty markers, caret between them.
  if (start === end) {
    const insert = marker + marker
    const newText = text.slice(0, start) + insert + text.slice(start)
    const caret = start + marker.length
    return { text: newText, selection: { anchor: caret, head: caret } }
  }

  const selectedText = text.slice(start, end)

  // Helper: build selection preserving the original direction.
  const directed = (lo: number, hi: number): EditorSelection =>
    reversed ? { anchor: hi, head: lo } : { anchor: lo, head: hi }

  // Case 1: markers are inside the selection (e.g. user selected "**bold**").
  if (
    selectedText.length >= marker.length * 2 &&
    selectedText.startsWith(marker) &&
    selectedText.endsWith(marker)
  ) {
    const inner = selectedText.slice(marker.length, selectedText.length - marker.length)
    const newText = text.slice(0, start) + inner + text.slice(end)
    return { text: newText, selection: directed(start, start + inner.length) }
  }

  // Case 2: markers are immediately outside the selection.
  const before = text.slice(Math.max(0, start - marker.length), start)
  const after = text.slice(end, end + marker.length)
  if (before === marker && after === marker) {
    const newText =
      text.slice(0, start - marker.length) +
      text.slice(start, end) +
      text.slice(end + marker.length)
    return {
      text: newText,
      selection: directed(start - marker.length, end - marker.length),
    }
  }

  // Case 3: wrap the selection with markers.
  const newText = text.slice(0, start) + marker + text.slice(start, end) + marker + text.slice(end)
  return {
    text: newText,
    selection: directed(start + marker.length, end + marker.length),
  }
}

/** Toggle `**` around the selection (Cmd/Ctrl+B). */
export function toggleBold(text: string, sel: EditorSelection): EditResult {
  return toggleFormat(text, sel, '**')
}

/** Toggle `*` around the selection (Cmd/Ctrl+I). */
export function toggleItalic(text: string, sel: EditorSelection): EditResult {
  return toggleFormat(text, sel, '*')
}

/** Toggle `` ` `` around the selection (inline code). */
export function toggleCode(text: string, sel: EditorSelection): EditResult {
  return toggleFormat(text, sel, '`')
}

/**
 * Insert a markdown link (Cmd/Ctrl+K).
 *
 * - Collapsed: insert `[]()` with the caret inside the brackets.
 * - Range: wrap as `[selection]()` with the caret on the URL portion.
 */
export function insertLink(text: string, sel: EditorSelection): EditResult {
  const start = Math.min(sel.anchor, sel.head)
  const end = Math.max(sel.anchor, sel.head)

  if (start === end) {
    const insert = '[]()'
    const newText = text.slice(0, start) + insert + text.slice(start)
    const caret = start + 1 // inside the brackets
    return { text: newText, selection: { anchor: caret, head: caret } }
  }

  const selectedText = text.slice(start, end)
  const newText = text.slice(0, start) + '[' + selectedText + ']()' + text.slice(end)
  // Caret between '(' and ')': start + '[' + selectedText + '](' = end + 3
  const caret = end + 3
  return { text: newText, selection: { anchor: caret, head: caret } }
}
