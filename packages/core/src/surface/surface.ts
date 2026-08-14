import type { Decoration, EditorSelection, Token } from '../model/types'
import type { PositionMap } from '../position/map'
import { renderToDom } from '../render/render'

export interface SurfaceOptions {
  readOnly: boolean
  spellcheck: boolean
  theme: string
  placeholder?: string
  mode?: 'live' | 'wysiwyg'
}

/**
 * The controlled `contentEditable` surface.
 *
 * Owns DOM concerns: the editable element, an inner container for block
 * content, and selection translation via a render-time PositionMap.
 *
 * The browser is never allowed to mutate content — every `beforeinput` is
 * `preventDefault`'d by the editor, and `render()` is the only writer.
 * (SPEC §6)
 */
export class EditingSurface {
  readonly el: HTMLElement
  private readonly inner: HTMLElement
  private positionMap: PositionMap | null = null

  constructor(opts: SurfaceOptions) {
    const el = document.createElement('div')
    el.className = 'typemd'
    el.setAttribute('role', 'textbox')
    el.setAttribute('aria-multiline', 'true')
    el.setAttribute('data-theme', opts.theme)
    el.contentEditable = opts.readOnly ? 'false' : 'true'
    el.spellcheck = opts.spellcheck
    el.setAttribute('autocorrect', 'off')
    el.setAttribute('autocomplete', 'off')
    el.setAttribute('autocapitalize', 'off')
    if (opts.placeholder) el.setAttribute('data-placeholder', opts.placeholder)
    if (opts.mode === 'wysiwyg') el.setAttribute('data-mode', 'wysiwyg')

    const inner = document.createElement('div')
    inner.className = 'typemd-inner'
    el.appendChild(inner)

    this.el = el
    this.inner = inner
  }

  /** Rebuild the DOM from block tokens + decorations and build the PositionMap. */
  render(text: string, blocks: Token[], decorations: Decoration[]): void {
    this.positionMap = renderToDom(this.inner, text, blocks, decorations)
  }

  focus(): void {
    this.el.focus()
  }

  /** Translate a DOM (node, offset) point to a source offset. */
  domToPos(node: Node | null, offset: number): number {
    return this.positionMap?.domToPos(node, offset) ?? 0
  }

  /** Read the current DOM selection as source offsets. */
  getSelection(): EditorSelection {
    if (!this.positionMap) return { anchor: 0, head: 0 }
    const win = this.el.ownerDocument.defaultView
    const sel = win ? win.getSelection() : null
    if (!sel || sel.rangeCount === 0) {
      return { anchor: 0, head: 0 }
    }
    return {
      anchor: this.positionMap.domToPos(sel.anchorNode, sel.anchorOffset),
      head: this.positionMap.domToPos(sel.focusNode, sel.focusOffset),
    }
  }

  /** Push a source-offset selection to the DOM via the position map. */
  setSelection(sel: EditorSelection): void {
    if (!this.positionMap) return
    const win = this.el.ownerDocument.defaultView
    if (!win) return
    const realSel = win.getSelection()
    if (!realSel) return

    const anchor = this.positionMap.posToDom(sel.anchor)
    const head = this.positionMap.posToDom(sel.head)

    // Use collapse + extend instead of Range + addRange so that backward
    // (upward) selections are preserved. The Range API cannot represent a
    // start-after-end range, so addRange collapses reversed selections.
    realSel.collapse(anchor.node, anchor.offset)
    realSel.extend(head.node, head.offset)
  }
}
