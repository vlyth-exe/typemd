import type { EditorSelection, TypemdOptions } from './model/types'
import { EditingSurface } from './surface/surface'
import { applyEdit, handleInput, type EditResult, type TextRange } from './surface/input'
import {
  beginComposition,
  commitComposition,
  compositionDisplay,
  createCompositionState,
  updateComposition,
  type CompositionState,
} from './surface/composition'
import { tokenize } from './tokenize'
import { decorate } from './decorate/decorator'
import { History } from './history/history'
import { toggleBold, toggleItalic, toggleCode, insertLink } from './commands/format'
import {
  indentLine,
  outdentLine,
  continueList,
  toggleHeading,
  toggleBulletList,
  toggleOrderedList,
  toggleBlockquote,
} from './commands/line'
import { renderMarkdownHtml } from './surface/clipboard'
import { Toolbar } from './toolbar/toolbar'
import { ContextMenu } from './toolbar/context-menu'

/**
 * Typemd — a live, Obsidian-style markdown editor.
 *
 * Phase 2: the controlled `contentEditable` loop with tokenization, a
 * block-structured DOM, and position-map-backed selection survival. Every
 * input is intercepted via `beforeinput` + `preventDefault`; the internal
 * `text` string is the single source of truth. On each edit the text is
 * tokenized, the DOM is rebuilt, a PositionMap is built alongside, and the
 * selection is restored. Decorations and reveal-on-focus arrive in Phase 3/4.
 * See docs/SPEC.md and docs/IMPLEMENTATION.md.
 */
export class Typemd {
  private readonly host: HTMLElement
  private readonly surface: EditingSurface
  private readonly options: TypemdOptions
  private readonly originalTextarea: HTMLTextAreaElement | null = null

  private text = ''
  private selection: EditorSelection = { anchor: 0, head: 0 }
  private composition: CompositionState = createCompositionState()
  private focused = false
  private isDragging = false
  private needsRender = false
  private lastFocusLine: { start: number; end: number } | null = null
  private history: History
  private suppressSelectionChange = false
  private listeners = new Map<string, Set<(...args: never[]) => void>>()
  private toolbar: Toolbar | null = null
  private contextMenu: ContextMenu | null = null

  static readonly version = '0.1.0'

  constructor(host: HTMLElement, options: TypemdOptions = {}) {
    this.host = host
    this.options = options

    if (options.onChange) this.on('change', options.onChange)
    if (options.onSelectionChange) this.on('selectionChange', options.onSelectionChange)
    if (options.onFocus) this.on('focus', options.onFocus)
    if (options.onBlur) this.on('blur', options.onBlur)

    if (host instanceof HTMLTextAreaElement) {
      this.originalTextarea = host
      if (options.initialValue === undefined) options.initialValue = host.value
      host.hidden = true
    }

    this.text = options.initialValue ?? ''
    this.selection = { anchor: this.text.length, head: this.text.length }
    this.history = new History({ text: this.text, selection: this.selection })

    this.surface = new EditingSurface({
      readOnly: options.readOnly ?? false,
      spellcheck: options.spellcheck ?? false,
      theme: options.theme ?? 'auto',
      placeholder: options.placeholder,
      mode: options.mode,
    })
    this.update()

    if (!options.readOnly) {
      this.bindEvents()
    }

    // Optional toolbar (sibling of the surface, before it).
    if (options.toolbar && !options.readOnly) {
      this.toolbar = new Toolbar(this, options.theme ?? 'auto')
    }

    // Optional context menu.
    if (options.contextMenu && !options.readOnly) {
      this.contextMenu = new ContextMenu(this, this.surface.el)
    }

    if (this.originalTextarea) {
      if (this.toolbar) this.host.after(this.toolbar.el)
      this.host.after(this.surface.el)
    } else {
      if (this.toolbar) this.host.appendChild(this.toolbar.el)
      this.host.appendChild(this.surface.el)
    }
  }

  // --- the update loop (Phase 2 core) ------------------------------------

  /**
   * Tokenize, render, and restore selection. Called after every text mutation.
   */
  private update(): void {
    const blocks = tokenize(this.text)
    // In WYSIWYG mode, never pass selection to decorate — markers stay hidden.
    const sel = this.focused && this.options.mode !== 'wysiwyg' ? this.selection : undefined
    const decorations = decorate(blocks, this.text, sel)
    this.surface.render(this.text, blocks, decorations)
    if (this.focused) this.surface.setSelection(this.selection)
    this.lastFocusLine = this.focused ? this.focusLineRange(this.selection) : null
    this.surface.el.toggleAttribute('data-empty', this.text.length === 0)
  }

  // --- event wiring -------------------------------------------------------

  private bindEvents(): void {
    const el = this.surface.el
    el.addEventListener('beforeinput', this.onBeforeInput)
    el.addEventListener('keydown', this.onKeyDown)
    el.addEventListener('compositionstart', this.onCompositionStart)
    el.addEventListener('compositionupdate', this.onCompositionUpdate)
    el.addEventListener('compositionend', this.onCompositionEnd)
    el.addEventListener('focus', this.onFocus)
    el.addEventListener('blur', this.onBlur)
    el.addEventListener('mousedown', this.onMouseDown)
    el.addEventListener('copy', this.onCopy)
    el.addEventListener('cut', this.onCut)
    document.addEventListener('mouseup', this.onMouseUp)
    document.addEventListener('selectionchange', this.onSelectionChange)
  }

  private onBeforeInput = (e: InputEvent): void => {
    e.preventDefault()
    if (this.options.readOnly) return

    if (e.isComposing || this.composition.active) {
      this.handleCompositionInput(e)
      return
    }

    const target = this.readTargetRange(e)
    const data = this.readData(e)
    const result = handleInput(this.text, e.inputType, target, data)
    if (result) this.applyResult(result, e.inputType)
  }

  private readTargetRange(e: InputEvent): TextRange {
    try {
      const ranges = e.getTargetRanges()
      if (ranges.length > 0) {
        const r = ranges[0]!
        return {
          start: this.surface.domToPos(r.startContainer, r.startOffset),
          end: this.surface.domToPos(r.endContainer, r.endOffset),
        }
      }
    } catch {
      // getTargetRanges() unsupported (e.g. jsdom) — fall back to selection.
    }
    const sel = this.surface.getSelection()
    this.selection = sel
    return { start: sel.anchor, end: sel.head }
  }

  private readData(e: InputEvent): string | null {
    if (e.dataTransfer) {
      try {
        const text = e.dataTransfer.getData('text/plain')
        if (text) return text
      } catch {
        /* dataTransfer not readable for this event */
      }
    }
    return e.data
  }

  // --- composition --------------------------------------------------------

  private handleCompositionInput(e: InputEvent): void {
    if (e.inputType === 'insertCompositionText' && e.data !== null) {
      this.composition = updateComposition(this.composition, e.data)
      this.renderComposition()
    }
  }

  private onCompositionStart = (): void => {
    this.composition = beginComposition(this.composition, this.selection)
  }

  private onCompositionUpdate = (e: CompositionEvent): void => {
    this.composition = updateComposition(this.composition, e.data)
    this.renderComposition()
  }

  private onCompositionEnd = (e: CompositionEvent): void => {
    this.composition = updateComposition(this.composition, e.data)
    const committed = commitComposition(this.composition)
    if (committed) {
      const beforeSelection = { ...this.selection }
      this.text = applyEdit(this.text, committed.start, committed.end, committed.buffer)
      const caret = committed.start + committed.buffer.length
      this.selection = { anchor: caret, head: caret }
      this.history.push(
        { text: this.text, selection: this.selection, beforeSelection },
        'insertCompositionText',
      )
    }
    this.composition = createCompositionState()
    this.update()
    this.emitChange()
  }

  private renderComposition(): void {
    const display = compositionDisplay(this.text, this.composition)
    const blocks = tokenize(display)
    const sel = this.focused && this.options.mode !== 'wysiwyg' ? this.selection : undefined
    const decorations = decorate(blocks, display, sel)
    this.surface.render(display, blocks, decorations)
  }

  // --- focus / blur ------------------------------------------------------

  private onFocus = (): void => {
    this.focused = true
    this.emit('focus')
    // Read the current cursor position before re-rendering — otherwise
    // update()'s setSelection would override the click position with
    // the stale stored selection.
    const win = this.surface.el.ownerDocument.defaultView
    const sel = win?.getSelection()
    if (sel && sel.rangeCount > 0 && this.surface.el.contains(sel.anchorNode)) {
      this.selection = this.surface.getSelection()
    }
    this.update()
  }

  private onBlur = (): void => {
    this.focused = false
    this.emit('blur')
    this.update()
  }

  // --- mouse drag tracking ----------------------------------------------

  private onMouseDown = (): void => {
    this.isDragging = true
  }

  private onMouseUp = (): void => {
    if (!this.isDragging) return
    this.isDragging = false
    if (this.needsRender) {
      this.needsRender = false
      this.update()
    }
  }

  // --- selection ---------------------------------------------------------

  private onSelectionChange = (): void => {
    if (this.options.readOnly || this.composition.active) return

    // Ignore the selectionchange that fires from our own setSelection call
    // (see update()). The stored selection is authoritative in that case.
    if (this.suppressSelectionChange) {
      this.suppressSelectionChange = false
      return
    }

    // Only react to selections within our editor.
    const win = this.surface.el.ownerDocument.defaultView
    if (!win) return
    const sel = win.getSelection()
    if (!sel || sel.rangeCount === 0) return
    if (!this.surface.el.contains(sel.anchorNode)) return

    const newSel = this.surface.getSelection()
    if (newSel.anchor === this.selection.anchor && newSel.head === this.selection.head) return

    this.selection = newSel
    this.emit('selectionChange', newSel)

    // Only re-render when the set of focused lines changes.
    const newRange = this.focusLineRange(newSel)
    if (
      this.lastFocusLine &&
      this.lastFocusLine.start === newRange.start &&
      this.lastFocusLine.end === newRange.end
    ) {
      return
    }

    // During a mouse drag, re-rendering destroys the DOM nodes being
    // selected and breaks the selection. Defer to mouseup.
    if (this.isDragging) {
      this.needsRender = true
      return
    }

    this.update()
  }

  /** Compute the [start, end) line range covered by a selection. */
  private focusLineRange(sel: EditorSelection): { start: number; end: number } {
    const aStart = this.lineStartOf(sel.anchor)
    const bStart = this.lineStartOf(sel.head)
    const aEnd = this.lineEndOf(sel.anchor)
    const bEnd = this.lineEndOf(sel.head)
    return { start: Math.min(aStart, bStart), end: Math.max(aEnd, bEnd) }
  }

  private lineStartOf(pos: number): number {
    const idx = this.text.lastIndexOf('\n', pos - 1)
    return idx === -1 ? 0 : idx + 1
  }

  private lineEndOf(pos: number): number {
    const idx = this.text.indexOf('\n', pos)
    return idx === -1 ? this.text.length : idx
  }

  // --- keybindings (SPEC §11.1) ------------------------------------------

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.options.readOnly) return
    if (this.composition.active) return // don't interfere with IME

    const mod = e.metaKey || e.ctrlKey
    const key = e.key.toLowerCase()

    // Format toggles
    if (mod && key === 'b') {
      e.preventDefault()
      this.exec('bold')
      return
    }
    if (mod && key === 'i') {
      e.preventDefault()
      this.exec('italic')
      return
    }
    if (mod && key === 'k') {
      e.preventDefault()
      this.exec('link')
      return
    }

    // Undo / redo
    if (mod && key === 'z' && !e.shiftKey) {
      e.preventDefault()
      this.exec('undo')
      return
    }
    if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
      e.preventDefault()
      this.exec('redo')
      return
    }

    // Tab indent / outdent
    if (e.key === 'Tab') {
      e.preventDefault()
      this.exec(e.shiftKey ? 'outdent' : 'indent')
      return
    }

    // Enter in list: continue or exit
    if (e.key === 'Enter' && !e.shiftKey && !mod) {
      const result = continueList(this.text, this.selection)
      if (result) {
        e.preventDefault()
        this.applyResult(result, 'continueList')
      }
      // else: fall through to beforeinput (default \n)
    }
  }

  // --- clipboard (SPEC §11.2) --------------------------------------------

  private onCopy = (e: ClipboardEvent): void => {
    e.preventDefault()
    const start = Math.min(this.selection.anchor, this.selection.head)
    const end = Math.max(this.selection.anchor, this.selection.head)
    if (start === end) return

    const md = this.text.slice(start, end)
    e.clipboardData?.setData('text/plain', md)
    e.clipboardData?.setData('text/html', renderMarkdownHtml(md))
  }

  private onCut = (e: ClipboardEvent): void => {
    e.preventDefault()
    const start = Math.min(this.selection.anchor, this.selection.head)
    const end = Math.max(this.selection.anchor, this.selection.head)
    if (start === end) return

    const md = this.text.slice(start, end)
    e.clipboardData?.setData('text/plain', md)
    e.clipboardData?.setData('text/html', renderMarkdownHtml(md))

    const result: EditResult = {
      text: applyEdit(this.text, start, end, ''),
      selection: { anchor: start, head: start },
    }
    this.applyResult(result, 'deleteByCut')
  }

  // --- history (undo/redo) (SPEC §12.1) ----------------------------------

  private undo(): void {
    const snap = this.history.undo()
    if (snap) {
      this.text = snap.text
      this.selection = snap.selection
      // Suppress the async selectionchange that fires from update()'s
      // setSelection — the restored position may land on a hidden marker,
      // and the posToDom → domToPos round-trip would drift the stored
      // selection away from the snapshot's value.
      this.suppressSelectionChange = true
      this.update()
      this.emitChange()
    }
  }

  private redo(): void {
    const snap = this.history.redo()
    if (snap) {
      this.text = snap.text
      this.selection = snap.selection
      this.suppressSelectionChange = true
      this.update()
      this.emitChange()
    }
  }

  // --- edit application ---------------------------------------------------

  private applyResult(result: EditResult, kind: string): void {
    const beforeSelection = { ...this.selection }
    this.text = result.text
    this.selection = result.selection
    this.history.push({ text: this.text, selection: this.selection, beforeSelection }, kind)
    this.update()
    this.emitChange()
  }

  private emit(event: string, ...args: unknown[]): void {
    const set = this.listeners.get(event)
    if (!set) return
    for (const cb of [...set]) {
      ;(cb as (...args: unknown[]) => void)(...args)
    }
  }

  private emitChange(): void {
    if (this.originalTextarea) this.originalTextarea.value = this.text
    this.emit('change', this.text)
  }

  // --- public API ---------------------------------------------------------

  getValue(): string {
    return this.text
  }

  setValue(md: string, opts?: { silent?: boolean }): void {
    this.text = md
    this.selection = { anchor: md.length, head: md.length }
    this.history.reset({ text: md, selection: this.selection })
    this.update()
    if (this.originalTextarea) this.originalTextarea.value = md
    if (!opts?.silent) this.emit('change', md)
  }

  getSelection(): EditorSelection {
    return { ...this.selection }
  }

  setSelection(sel: EditorSelection): void {
    this.selection = sel
    this.surface.setSelection(sel)
  }

  focus(): void {
    this.surface.focus()
  }

  on(event: 'change', cb: (md: string) => void): () => void
  on(event: 'selectionChange', cb: (sel: EditorSelection) => void): () => void
  on(event: 'focus' | 'blur', cb: () => void): () => void
  on(event: string, cb: (...args: never[]) => void): () => void {
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(cb)
    return () => this.off(event, cb)
  }

  off(event: string, cb: (...args: never[]) => void): void {
    this.listeners.get(event)?.delete(cb)
  }

  /**
   * Return the set of formatting marks active at the current cursor position.
   *
   * Used by the toolbar and context menu to highlight active buttons. Returns
   * mark names: `bold`, `italic`, `code`, `link`, `heading1`–`heading3`,
   * `bulletList`, `orderedList`, `quote`.
   */
  getActiveMarks(): Set<string> {
    const marks = new Set<string>()
    const pos = Math.min(this.selection.anchor, this.selection.head)
    const blocks = tokenize(this.text)

    for (const block of blocks) {
      if (pos < block.start || pos > block.end) continue

      if (block.type === 'heading') {
        const level = block.level ?? 1
        if (level >= 1 && level <= 3) marks.add(`heading${level}`)
        else if (level > 3) marks.add('heading3') // collapse H4–H6 into H3 for toolbar
      } else if (block.type === 'blockquote') {
        marks.add('quote')
      } else if (block.type === 'list-item') {
        const marker = block.marker ?? ''
        if (/^[-*+]/.test(marker)) marks.add('bulletList')
        else if (/^\d/.test(marker)) marks.add('orderedList')
      }

      // Check inline children.
      if (block.children) {
        for (const child of block.children) {
          if (pos < child.start || pos > child.end) continue
          switch (child.type) {
            case 'strong':
              marks.add('bold')
              break
            case 'em':
              marks.add('italic')
              break
            case 'code-inline':
              marks.add('code')
              break
            case 'link':
            case 'image':
              marks.add('link')
              break
          }
        }
      }
    }

    return marks
  }

  /**
   * Execute a command programmatically (SPEC §13).
   *
   * Supported commands: `bold`, `italic`, `code`, `link`, `heading1`,
   * `heading2`, `heading3`, `bulletList`, `orderedList`, `quote`,
   * `indent`, `outdent`, `undo`, `redo`.
   */
  exec(command: string): void {
    switch (command) {
      case 'bold':
        this.applyResult(toggleBold(this.text, this.selection), 'bold')
        break
      case 'italic':
        this.applyResult(toggleItalic(this.text, this.selection), 'italic')
        break
      case 'code':
        this.applyResult(toggleCode(this.text, this.selection), 'code')
        break
      case 'link':
        this.applyResult(insertLink(this.text, this.selection), 'link')
        break
      case 'heading1':
        this.applyResult(toggleHeading(this.text, this.selection, 1), 'heading')
        break
      case 'heading2':
        this.applyResult(toggleHeading(this.text, this.selection, 2), 'heading')
        break
      case 'heading3':
        this.applyResult(toggleHeading(this.text, this.selection, 3), 'heading')
        break
      case 'bulletList':
        this.applyResult(toggleBulletList(this.text, this.selection), 'bulletList')
        break
      case 'orderedList':
        this.applyResult(toggleOrderedList(this.text, this.selection), 'orderedList')
        break
      case 'quote':
        this.applyResult(toggleBlockquote(this.text, this.selection), 'quote')
        break
      case 'indent':
        this.applyResult(indentLine(this.text, this.selection), 'indent')
        break
      case 'outdent':
        this.applyResult(outdentLine(this.text, this.selection), 'outdent')
        break
      case 'undo':
        this.undo()
        break
      case 'redo':
        this.redo()
        break
    }
  }

  destroy(): void {
    const el = this.surface.el
    el.removeEventListener('beforeinput', this.onBeforeInput)
    el.removeEventListener('keydown', this.onKeyDown)
    el.removeEventListener('compositionstart', this.onCompositionStart)
    el.removeEventListener('compositionupdate', this.onCompositionUpdate)
    el.removeEventListener('compositionend', this.onCompositionEnd)
    el.removeEventListener('focus', this.onFocus)
    el.removeEventListener('blur', this.onBlur)
    el.removeEventListener('mousedown', this.onMouseDown)
    el.removeEventListener('copy', this.onCopy)
    el.removeEventListener('cut', this.onCut)
    document.removeEventListener('mouseup', this.onMouseUp)
    document.removeEventListener('selectionchange', this.onSelectionChange)
    this.toolbar?.destroy()
    this.contextMenu?.destroy()
    el.remove()
    if (this.originalTextarea) this.originalTextarea.hidden = false
  }

  static mount(selector: string | HTMLElement, options?: TypemdOptions): Typemd {
    const el =
      typeof selector === 'string' ? document.querySelector<HTMLElement>(selector) : selector
    if (!el) throw new Error(`Typemd: target "${selector as string}" not found`)
    return new Typemd(el, options ?? {})
  }
}
