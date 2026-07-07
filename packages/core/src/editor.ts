import type { TypemdOptions } from './model/types'

/**
 * Typemd — a live, Obsidian-style markdown editor.
 *
 * NOTE: This is a Phase 0 scaffold. The controlled `contentEditable` /
 * `beforeinput` editing loop, tokenizer, decorations, and reveal-on-focus
 * behavior arrive in later phases. See docs/IMPLEMENTATION.md.
 *
 * For now the editor mounts a `contentEditable` surface seeded with the
 * initial value and keeps the host `<textarea>` (if any) in sync. This exists
 * only to validate the project wiring end-to-end.
 */
export class Typemd {
  private readonly host: HTMLElement
  private readonly surface: HTMLElement
  private readonly options: TypemdOptions
  private readonly originalTextarea: HTMLTextAreaElement | null = null

  constructor(host: HTMLElement, options: TypemdOptions = {}) {
    this.host = host
    this.options = options

    if (host instanceof HTMLTextAreaElement) {
      this.originalTextarea = host
      if (options.initialValue === undefined) options.initialValue = host.value
      host.hidden = true
    }

    const initialValue = options.initialValue ?? ''

    this.surface = document.createElement('div')
    this.surface.className = 'typemd'
    this.surface.setAttribute('role', 'textbox')
    this.surface.setAttribute('aria-multiline', 'true')
    this.surface.setAttribute('data-theme', options.theme ?? 'auto')
    this.surface.contentEditable = options.readOnly ? 'false' : 'true'
    this.surface.spellcheck = options.spellcheck ?? false
    this.surface.textContent = initialValue

    // Basic sync. Replaced by the beforeinput loop in Phase 1.
    this.surface.addEventListener('input', () => {
      const value = this.getValue()
      if (this.originalTextarea) this.originalTextarea.value = value
      this.options.onChange?.(value)
    })

    if (this.originalTextarea) {
      this.host.after(this.surface)
    } else {
      this.host.appendChild(this.surface)
    }
  }

  getValue(): string {
    return this.surface.textContent ?? ''
  }

  setValue(md: string): void {
    this.surface.textContent = md
    if (this.originalTextarea) this.originalTextarea.value = md
  }

  focus(): void {
    this.surface.focus()
  }

  destroy(): void {
    this.surface.remove()
    if (this.originalTextarea) this.originalTextarea.hidden = false
  }

  static mount(
    selector: string | HTMLElement,
    options?: TypemdOptions,
  ): Typemd {
    const el =
      typeof selector === 'string'
        ? document.querySelector<HTMLElement>(selector)
        : selector
    if (!el) throw new Error(`Typemd: target "${selector as string}" not found`)
    return new Typemd(el, options ?? {})
  }
}
