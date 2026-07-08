import type { EditorSelection } from '../model/types'

/**
 * Selection controller: saves and restores the selection across re-renders
 * using source offsets. (SPEC §10)
 *
 * In the edit path the post-edit selection is already known (from
 * `handleInput`), so explicit save/restore isn't needed there. This
 * controller is used for programmatic re-renders (`setValue`) and establishes
 * the interface for Phase 3+ where selection logic becomes more complex.
 */
export class SelectionController {
  private saved: EditorSelection | null = null

  constructor(
    private readonly get: () => EditorSelection,
    private readonly set: (sel: EditorSelection) => void,
  ) {}

  /** Snapshot the current selection as source offsets (before re-render). */
  save(): void {
    this.saved = this.get()
  }

  /** Restore the saved selection (after re-render, via the position map). */
  restore(): void {
    if (this.saved) {
      this.set(this.saved)
      this.saved = null
    }
  }

  /** Restore a specific selection (when the post-edit position is known). */
  restoreSelection(sel: EditorSelection): void {
    this.set(sel)
  }
}
