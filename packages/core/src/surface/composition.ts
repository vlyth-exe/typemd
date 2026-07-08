import type { EditorSelection } from '../model/types'

/**
 * IME composition state machine.
 *
 * `beforeinput` does not fire reliably during CJK/IME composition, so TYPEmd
 * buffers the composition string for display and only commits it to `text` on
 * `compositionend` (see docs/SPEC.md §6.3).
 */
export interface CompositionState {
  active: boolean
  /** Offset where composition began (the selection anchor at compositionstart). */
  start: number
  /** End of the range being replaced by the composition. */
  end: number
  /** The current (uncommitted) composition string. */
  buffer: string
}

export function createCompositionState(): CompositionState {
  return { active: false, start: 0, end: 0, buffer: '' }
}

/** Enter composition, anchoring at the current selection. */
export function beginComposition(
  _state: CompositionState,
  selection: EditorSelection,
): CompositionState {
  return {
    active: true,
    start: Math.min(selection.anchor, selection.head),
    end: Math.max(selection.anchor, selection.head),
    buffer: '',
  }
}

/** Update the in-progress buffer (does not touch `text`). */
export function updateComposition(
  state: CompositionState,
  data: string | null,
): CompositionState {
  if (!state.active) return state
  return { ...state, buffer: data ?? '' }
}

/** The composition range + buffer ready to commit, or null if inactive. */
export function commitComposition(state: CompositionState): {
  start: number
  end: number
  buffer: string
} | null {
  if (!state.active) return null
  return { start: state.start, end: state.end, buffer: state.buffer }
}

/**
 * The text to show in the DOM while composing: the source text with the
 * composition buffer spliced in at the composition range. The committed
 * `text` is left untouched until `compositionend`.
 */
export function compositionDisplay(text: string, state: CompositionState): string {
  if (!state.active) return text
  return text.slice(0, state.start) + state.buffer + text.slice(state.end)
}
