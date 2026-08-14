import type { Typemd } from '../editor'

interface ToolbarButton {
  cmd: string
  label: string
  title: string
  mark?: string
  sep?: false
}
interface ToolbarSeparator {
  sep: true
}

type ToolbarItem = ToolbarButton | ToolbarSeparator

const ITEMS: ToolbarItem[] = [
  { cmd: 'bold', label: 'B', title: 'Bold (Ctrl+B)', mark: 'bold' },
  { cmd: 'italic', label: 'I', title: 'Italic (Ctrl+I)', mark: 'italic' },
  { cmd: 'code', label: '</>', title: 'Inline code', mark: 'code' },
  { cmd: 'link', label: '🔗', title: 'Link (Ctrl+K)', mark: 'link' },
  { sep: true },
  { cmd: 'heading1', label: 'H1', title: 'Heading 1', mark: 'heading1' },
  { cmd: 'heading2', label: 'H2', title: 'Heading 2', mark: 'heading2' },
  { cmd: 'heading3', label: 'H3', title: 'Heading 3', mark: 'heading3' },
  { sep: true },
  { cmd: 'bulletList', label: '•', title: 'Bullet list', mark: 'bulletList' },
  { cmd: 'orderedList', label: '1.', title: 'Numbered list', mark: 'orderedList' },
  { cmd: 'quote', label: '❝', title: 'Quote', mark: 'quote' },
  { sep: true },
  { cmd: 'undo', label: '↶', title: 'Undo (Ctrl+Z)' },
  { cmd: 'redo', label: '↷', title: 'Redo (Ctrl+Y)' },
]

/**
 * A formatting toolbar rendered above the editor surface.
 *
 * Buttons call `editor.exec(command)` and reflect active formatting state
 * (e.g. the Bold button is highlighted when the cursor is inside `**bold**`).
 * Uses `mousedown` + `preventDefault` so the editor never loses focus.
 */
export class Toolbar {
  readonly el: HTMLElement
  private readonly editor: Typemd
  private readonly buttons = new Map<string, HTMLButtonElement>()
  private readonly unsub: (() => void)[] = []

  constructor(editor: Typemd, theme: string) {
    this.editor = editor
    this.el = document.createElement('div')
    this.el.className = 'typemd-toolbar'
    this.el.setAttribute('data-theme', theme)
    this.el.setAttribute('role', 'toolbar')
    this.el.setAttribute('aria-label', 'Formatting toolbar')

    this.build()
    this.updateState()

    // Update button states on selection / text changes.
    this.unsub.push(editor.on('selectionChange', () => this.updateState()))
    this.unsub.push(editor.on('change', () => this.updateState()))
  }

  private build(): void {
    for (const item of ITEMS) {
      if ('sep' in item) {
        const sep = document.createElement('span')
        sep.className = 'typemd-toolbar-sep'
        this.el.appendChild(sep)
        continue
      }

      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'typemd-toolbar-btn'
      btn.textContent = item.label
      btn.title = item.title
      btn.setAttribute('aria-label', item.title)
      // Mousedown — not click — so the editor surface keeps focus.
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault()
        this.editor.exec(item.cmd)
        this.editor.focus()
      })
      if (item.mark) this.buttons.set(item.mark, btn)
      this.el.appendChild(btn)
    }
  }

  /** Sync button active states with the editor's current marks. */
  updateState(): void {
    const marks = this.editor.getActiveMarks()
    for (const [mark, btn] of this.buttons) {
      btn.classList.toggle('active', marks.has(mark))
    }
  }

  setVisible(visible: boolean): void {
    this.el.style.display = visible ? '' : 'none'
  }

  destroy(): void {
    for (const fn of this.unsub) fn()
    this.buttons.clear()
    this.el.remove()
  }
}
