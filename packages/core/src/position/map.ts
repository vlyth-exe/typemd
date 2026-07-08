/**
 * A single entry in the position map: maps a source-text offset to a DOM text
 * node and tracks how many characters that node covers. (SPEC §7.2)
 *
 * In Phase 2 all entries are `selectable: true`. Phase 3's hidden decorations
 * will introduce non-selectable entries.
 */
export interface MapEntry {
  /** Source offset of the text node's first character. */
  pos: number
  /** The DOM text node. */
  node: Node
  /** Character length of the text node. */
  length: number
  /** Whether the caret can legally land inside this text node. */
  selectable: boolean
}

/**
 * Maps between source-text offsets and DOM caret positions.
 *
 * Built fresh on every render alongside the DOM tree. This is "the hardest
 * subsystem" (SPEC §7) — correctness here determines whether the cursor
 * survives re-renders.
 */
export class PositionMap {
  constructor(
    private readonly entries: MapEntry[],
    private readonly root: HTMLElement,
  ) {}

  // --- source offset → DOM point -----------------------------------------

  /**
   * Find the DOM caret position for a source offset.
   * Returns the nearest SELECTABLE entry at-or-before `pos` (SPEC §7.2).
   *
   * Non-selectable entries (text inside `display:none` hidden spans) are
   * skipped so the cursor never lands in a position the browser cannot
   * place the selection. If no selectable entry exists at-or-before `pos`,
   * we fall forward to the first selectable entry in the map.
   */
  posToDom(pos: number): { node: Node; offset: number } {
    if (this.entries.length === 0) {
      return { node: this.root, offset: 0 }
    }

    // Find the nearest selectable entry at-or-before pos.
    let found: MapEntry | null = null
    for (const entry of this.entries) {
      if (entry.pos > pos) break
      if (entry.selectable) found = entry
    }

    // No selectable entry at-or-before pos → fall forward to the first
    // selectable entry (e.g. pos is before all selectable text).
    if (!found) {
      for (const entry of this.entries) {
        if (entry.selectable) {
          found = entry
          break
        }
      }
    }

    if (!found) return { node: this.root, offset: 0 }

    const offset = Math.max(0, Math.min(pos - found.pos, found.length))
    return { node: found.node, offset }
  }

  // --- DOM point → source offset ----------------------------------------

  /** Convert a DOM (node, offset) point to a source-text offset. */
  domToPos(node: Node | null, offset: number): number {
    if (!node) return 0

    // Direct text-node match — the common case.
    for (const entry of this.entries) {
      if (entry.node === node) {
        return entry.pos + Math.min(Math.max(offset, 0), entry.length)
      }
    }

    // Element node: the browser gave a child index instead of a text offset.
    // Normalise to the adjacent text node.
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement

      // Is this element the parent of one of our text nodes?
      for (const entry of this.entries) {
        if (entry.node.parentElement === el) {
          return offset === 0 ? entry.pos : entry.pos + entry.length
        }
      }

      // Is this the root? Descend to find the text node at this child index.
      if (el === this.root) {
        return this.rootChildToPos(offset)
      }
    }

    return 0
  }

  /**
   * Handle the case where the selection is anchored on the root element with
   * a child index offset (e.g. clicking at the very start/end of the editor).
   */
  private rootChildToPos(childIndex: number): number {
    const children = this.root.childNodes
    if (children.length === 0) return 0

    // Accumulate positions of children before the index.
    let pos = 0
    for (let i = 0; i < childIndex && i < children.length; i++) {
      const child = children[i]!
      const entry = this.findEntryForSubtree(child)
      if (entry) pos = entry.pos + entry.length
    }

    // Check the child at childIndex itself (caret before it).
    if (childIndex < children.length) {
      const child = children[childIndex]!
      const entry = this.findEntryForSubtree(child)
      if (entry) return entry.pos
    }

    return pos
  }

  /** Find the first entry whose text node is inside (or is) the given node. */
  private findEntryForSubtree(node: Node): MapEntry | null {
    if (node.nodeType === Node.TEXT_NODE) {
      for (const entry of this.entries) {
        if (entry.node === node) return entry
      }
    }
    const el = node as HTMLElement
    for (const entry of this.entries) {
      if (entry.node.parentElement === el) return entry
    }
    // Descend one more level (shouldn't happen in Phase 2, but be safe).
    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i]!
      if (child.nodeType === Node.ELEMENT_NODE) {
        for (const entry of this.entries) {
          if (entry.node.parentElement === child) return entry
        }
      }
    }
    return null
  }

  /** Read the source range covered by the map. */
  get extent(): number {
    if (this.entries.length === 0) return 0
    const last = this.entries[this.entries.length - 1]!
    return last.pos + last.length
  }
}
