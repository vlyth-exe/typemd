import type { EditorSelection } from '../model/types'

/** A snapshot of editor state stored in the history stack. */
export interface HistorySnapshot {
  text: string
  selection: EditorSelection
  /**
   * The selection *before* this edit was applied. On undo, this is
   * restored instead of the previous snapshot's `selection` so the
   * cursor returns to where it was before the edit — not to where it
   * was after the *previous* edit.
   */
  beforeSelection?: EditorSelection
}

export interface HistoryOptions {
  /** Maximum number of snapshots to retain (default 500). */
  maxDepth?: number
  /** Coalescing window in ms (default 400). */
  coalesceMs?: number
}

/** Input types that are eligible for coalescing (rapid consecutive edits). */
const COALESCEABLE = new Set(['insertText', 'deleteContentBackward', 'deleteContentForward'])

/**
 * Snapshot-based undo/redo history (SPEC §12.1).
 *
 * Stores post-edit `{text, selection}` snapshots. Consecutive coalesceable
 * edits (plain typing, backspace) within a short time window are merged into
 * a single undo step. Structure-changing edits (Enter, format commands, etc.)
 * always push a new entry.
 */
export class History {
  private stack: HistorySnapshot[]
  private index: number
  private lastEditTime: number
  private lastEditKind: string
  private readonly maxDepth: number
  private readonly coalesceMs: number

  constructor(initial: HistorySnapshot, options?: HistoryOptions) {
    this.stack = [{ text: initial.text, selection: { ...initial.selection } }]
    this.index = 0
    this.lastEditTime = 0
    this.lastEditKind = ''
    this.maxDepth = options?.maxDepth ?? 500
    this.coalesceMs = options?.coalesceMs ?? 400
  }

  /**
   * Push a new snapshot. If `kind` matches the previous edit kind, is
   * coalesceable, and within the time window, the current top is replaced
   * instead of pushing a new entry.
   */
  push(snapshot: HistorySnapshot, kind: string): void {
    const now = Date.now()
    const canCoalesce =
      kind === this.lastEditKind &&
      COALESCEABLE.has(kind) &&
      now - this.lastEditTime < this.coalesceMs

    if (canCoalesce) {
      // Preserve the original beforeSelection — coalesced edits are a
      // single undo step, so the pre-edit position is from the first
      // edit in the chain.
      this.stack[this.index] = {
        text: snapshot.text,
        selection: { ...snapshot.selection },
        beforeSelection: this.stack[this.index]!.beforeSelection,
      }
    } else {
      // Truncate any redo entries after the current index.
      this.stack = this.stack.slice(0, this.index + 1)
      this.stack.push({
        text: snapshot.text,
        selection: { ...snapshot.selection },
        beforeSelection: snapshot.beforeSelection ? { ...snapshot.beforeSelection } : undefined,
      })
      this.index++

      // Trim oldest entries if over the depth cap.
      if (this.stack.length > this.maxDepth) {
        const excess = this.stack.length - this.maxDepth
        this.stack = this.stack.slice(excess)
        this.index -= excess
      }
    }

    this.lastEditTime = now
    this.lastEditKind = kind
  }

  /**
   * Undo: move back one step and return the snapshot to restore.
   * The selection is taken from the *current* entry's `beforeSelection`
   * (where the cursor was before the edit being undone), falling back
   * to the previous snapshot's selection for entries that predate the
   * beforeSelection field.
   */
  undo(): HistorySnapshot | null {
    if (this.index <= 0) return null
    const current = this.stack[this.index]!
    this.index--
    const prev = this.stack[this.index]!
    return {
      text: prev.text,
      selection: current.beforeSelection ? { ...current.beforeSelection } : { ...prev.selection },
    }
  }

  /** Redo: move forward one step and return the snapshot to restore. */
  redo(): HistorySnapshot | null {
    if (this.index >= this.stack.length - 1) return null
    this.index++
    const snap = this.stack[this.index]!
    return { text: snap.text, selection: { ...snap.selection } }
  }

  canUndo(): boolean {
    return this.index > 0
  }

  canRedo(): boolean {
    return this.index < this.stack.length - 1
  }

  /** Reset history to a single snapshot (e.g. after `setValue`). */
  reset(snapshot: HistorySnapshot): void {
    this.stack = [{ text: snapshot.text, selection: { ...snapshot.selection } }]
    this.index = 0
    this.lastEditTime = 0
    this.lastEditKind = ''
  }
}
