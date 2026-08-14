import type { Typemd } from '../editor'

interface MenuItem {
  cmd: string
  label: string
  mark?: string
  sep?: false
}
interface MenuSeparator {
  sep: true
}

type MenuItemDef = MenuItem | MenuSeparator

const ITEMS: MenuItemDef[] = [
  { cmd: 'bold', label: 'Bold', mark: 'bold' },
  { cmd: 'italic', label: 'Italic', mark: 'italic' },
  { cmd: 'code', label: 'Inline code', mark: 'code' },
  { cmd: 'link', label: 'Link', mark: 'link' },
  { sep: true },
  { cmd: 'heading1', label: 'Heading 1', mark: 'heading1' },
  { cmd: 'heading2', label: 'Heading 2', mark: 'heading2' },
  { cmd: 'heading3', label: 'Heading 3', mark: 'heading3' },
  { sep: true },
  { cmd: 'bulletList', label: 'Bullet list', mark: 'bulletList' },
  { cmd: 'orderedList', label: 'Numbered list', mark: 'orderedList' },
  { cmd: 'quote', label: 'Quote', mark: 'quote' },
]

/**
 * A right-click context menu with formatting options.
 *
 * Listens for `contextmenu` on the editor surface and shows a custom menu
 * at the cursor position. Closes on outside click, Escape, or selection.
 */
export class ContextMenu {
  readonly el: HTMLElement
  private readonly editor: Typemd
  private readonly buttons = new Map<string, HTMLButtonElement>()
  private readonly onDocClick: (e: MouseEvent) => void
  private readonly onKey: (e: KeyboardEvent) => void

  constructor(editor: Typemd, surface: HTMLElement) {
    this.editor = editor

    this.el = document.createElement('div')
    this.el.className = 'typemd-context-menu'
    this.el.setAttribute('role', 'menu')
    this.el.style.display = 'none'
    this.build()
    document.body.appendChild(this.el)

    // Show menu on right-click inside the editor.
    surface.addEventListener('contextmenu', (e) => {
      e.preventDefault()
      this.show(e.clientX, e.clientY)
    })

    // Close on outside click.
    this.onDocClick = (e: MouseEvent): void => {
      if (!this.el.contains(e.target as Node)) this.hide()
    }
    document.addEventListener('click', this.onDocClick)

    // Close on Escape.
    this.onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') this.hide()
    }
    document.addEventListener('keydown', this.onKey)
  }

  private build(): void {
    for (const item of ITEMS) {
      if ('sep' in item) {
        const sep = document.createElement('div')
        sep.className = 'typemd-context-menu-sep'
        this.el.appendChild(sep)
        continue
      }

      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'typemd-context-menu-item'
      btn.textContent = item.label
      btn.setAttribute('role', 'menuitem')
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault()
        this.editor.exec(item.cmd)
        this.editor.focus()
        this.hide()
      })
      if (item.mark) this.buttons.set(item.mark, btn)
      this.el.appendChild(btn)
    }
  }

  /** Show the menu at viewport coordinates and update item states. */
  show(x: number, y: number): void {
    const marks = this.editor.getActiveMarks()
    for (const [mark, btn] of this.buttons) {
      btn.classList.toggle('active', marks.has(mark))
    }

    this.el.style.display = ''
    // Position: prefer below-right of cursor; flip if overflow.
    const rect = this.el.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const left = x + rect.width > vw ? vw - rect.width - 4 : x
    const top = y + rect.height > vh ? vh - rect.height - 4 : y
    this.el.style.left = `${left}px`
    this.el.style.top = `${top}px`
  }

  hide(): void {
    this.el.style.display = 'none'
  }

  destroy(): void {
    document.removeEventListener('click', this.onDocClick)
    document.removeEventListener('keydown', this.onKey)
    this.buttons.clear()
    this.el.remove()
  }
}
