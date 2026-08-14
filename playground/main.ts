import { Typemd } from '../packages/core/src'
import '../packages/core/styles/typemd.css'

// --- Version badge ---
const versionEl = document.getElementById('version')
if (versionEl) versionEl.textContent = `v${Typemd.version}`

const mirror = document.getElementById('mirror')

// --- Track current theme for all editors ---
let currentTheme: 'light' | 'dark' | 'auto' = 'light'

// --- WYSIWYG mode with toolbar + context menu ---
const wysiwygEditor = new Typemd(document.getElementById('wysiwyg') as HTMLElement, {
  initialValue:
    '# Welcome to TYPEmd\n\nThis editor uses **WYSIWYG mode** — raw markdown syntax is always hidden.\n\n- No `*` or `#` visible\n- Use the **toolbar** above\n- Or **right-click** for a context menu\n\n> Perfect for users unfamiliar with markdown!',
  theme: currentTheme,
  mode: 'wysiwyg',
  toolbar: true,
  contextMenu: true,
  onChange: (md) => {
    if (mirror) mirror.textContent = md
  },
})

// Seed the mirror with the initial value.
if (mirror) mirror.textContent = wysiwygEditor.getValue()

// --- <textarea> mounting with placeholder ---
const noteEl = document.getElementById('note') as HTMLTextAreaElement
const ta = Typemd.mount(noteEl, {
  theme: currentTheme,
  placeholder: 'Start typing markdown...',
  onChange: (md) => {
    console.log('[textarea]', md)
    if (mirror) mirror.textContent = md
  },
})

// --- <div> mounting with on() event API ---
const divEditor = new Typemd(document.getElementById('editor') as HTMLElement, {
  initialValue: '# From a div\n\nEdit me. Try **bold**, *italic*, `code`.',
  theme: currentTheme,
})

divEditor.on('change', (md: string) => console.log('[div]', md))
divEditor.on('focus', () => console.log('[div] focused'))
divEditor.on('blur', () => console.log('[div] blurred'))

// --- Read-only mode ---
const roEditor = new Typemd(document.getElementById('readonly') as HTMLElement, {
  initialValue:
    '# Read-only\n\nThis editor is **read-only** — try editing!\n\n- You can see\n- But not touch',
  theme: currentTheme,
  readOnly: true,
})

// --- Theme switcher ---
const switcher = document.getElementById('theme-switcher')
if (switcher) {
  switcher.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    const theme = target.dataset.theme
    if (!theme) return

    currentTheme = theme as 'light' | 'dark' | 'auto'

    // Update active button
    for (const btn of switcher.querySelectorAll('button')) {
      btn.classList.toggle('active', btn.dataset.theme === theme)
    }

    // Apply to all editors (CSS variables only — no re-render)
    const editors = [wysiwygEditor, ta, divEditor, roEditor]
    for (const editor of editors) {
      const el = (editor as unknown as { surface: { el: HTMLElement } }).surface.el
      el.setAttribute('data-theme', theme)
      // Also update toolbar if present
      const toolbar = (editor as unknown as { toolbar?: { el: HTMLElement } }).toolbar
      if (toolbar) toolbar.el.setAttribute('data-theme', theme)
    }
  })
}
