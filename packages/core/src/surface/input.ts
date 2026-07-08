import type { EditorSelection } from '../model/types'

/** A half-open range of character offsets into the source text. */
export interface TextRange {
  start: number
  end: number
}

/** The outcome of processing one input event. */
export interface EditResult {
  text: string
  selection: EditorSelection
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

/**
 * Splice the source text: replace the half-open range [start, end) with
 * `insert`. Offsets are clamped to valid bounds and reordered if reversed.
 */
export function applyEdit(
  text: string,
  start: number,
  end: number,
  insert: string,
): string {
  const s = clamp(start, 0, text.length)
  const e = clamp(end, 0, text.length)
  return text.slice(0, Math.min(s, e)) + insert + text.slice(Math.max(s, e))
}

function isWhitespace(ch: string | undefined): boolean {
  return ch !== undefined && /\s/.test(ch)
}

/** Offset of the word boundary to the left of `pos` (for deleteWordBackward). */
export function wordBoundaryBack(text: string, pos: number): number {
  let i = clamp(pos, 0, text.length)
  // Skip whitespace to the left, then the run of non-whitespace before it.
  while (i > 0 && isWhitespace(text[i - 1])) i--
  while (i > 0 && !isWhitespace(text[i - 1])) i--
  return i
}

/** Offset of the word boundary to the right of `pos` (for deleteWordForward). */
export function wordBoundaryForward(text: string, pos: number): number {
  let i = clamp(pos, 0, text.length)
  // Skip whitespace to the right, then the run of non-whitespace after it.
  while (i < text.length && isWhitespace(text[i])) i++
  while (i < text.length && !isWhitespace(text[i])) i++
  return i
}

function collapsed(start: number, end: number): boolean {
  return start === end
}

function caret(at: number): EditorSelection {
  return { anchor: at, head: at }
}

/**
 * Pure dispatch: map a `beforeinput` inputType to a text mutation.
 *
 * @param text     the current source text
 * @param inputType the `InputEvent.inputType`
 * @param target   the edit target range (from `getTargetRanges` or selection)
 * @param data     the input data (text / clipboard payload), or null
 * @returns the new text + selection, or null if the inputType is unrecognized
 */
export function handleInput(
  text: string,
  inputType: string,
  target: TextRange,
  data: string | null,
): EditResult | null {
  const { start, end } = target
  const len = text.length

  switch (inputType) {
    case 'insertText':
    case 'insertReplacementText':
    case 'insertFromPaste':
    case 'insertFromDrop': {
      const insert = data ?? ''
      const next = applyEdit(text, start, end, insert)
      return { text: next, selection: caret(Math.min(start, end) + insert.length) }
    }

    case 'insertParagraph':
    case 'insertLineBreak': {
      const next = applyEdit(text, start, end, '\n')
      return { text: next, selection: caret(Math.min(start, end) + 1) }
    }

    case 'deleteContentBackward': {
      const e = end
      const s = collapsed(start, end) ? Math.max(0, start - 1) : start
      return { text: applyEdit(text, s, e, ''), selection: caret(Math.min(s, e)) }
    }

    case 'deleteContentForward': {
      const s = start
      const e = collapsed(start, end) ? Math.min(len, start + 1) : end
      return { text: applyEdit(text, s, e, ''), selection: caret(Math.min(s, e)) }
    }

    case 'deleteWordBackward': {
      const e = end
      const s = collapsed(start, end) ? wordBoundaryBack(text, start) : start
      return { text: applyEdit(text, s, e, ''), selection: caret(Math.min(s, e)) }
    }

    case 'deleteWordForward': {
      const s = start
      const e = collapsed(start, end) ? wordBoundaryForward(text, start) : end
      return { text: applyEdit(text, s, e, ''), selection: caret(Math.min(s, e)) }
    }

    case 'deleteByCut':
    case 'deleteByDrag': {
      return { text: applyEdit(text, start, end, ''), selection: caret(Math.min(start, end)) }
    }

    default:
      return null
  }
}
