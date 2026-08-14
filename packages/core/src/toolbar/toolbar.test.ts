import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { Typemd } from '../editor'
import { toggleCode } from '../commands/format'
import {
  toggleHeading,
  toggleBulletList,
  toggleOrderedList,
  toggleBlockquote,
} from '../commands/line'

// --- toggleCode ----------------------------------------------------------

describe('toggleCode', () => {
  it('wraps selected text with backticks', () => {
    const result = toggleCode('hello world', { anchor: 0, head: 5 })
    expect(result.text).toBe('`hello` world')
    expect(result.selection).toEqual({ anchor: 1, head: 6 })
  })

  it('unwraps when selection includes backticks', () => {
    const result = toggleCode('`hello` world', { anchor: 0, head: 7 })
    expect(result.text).toBe('hello world')
    expect(result.selection).toEqual({ anchor: 0, head: 5 })
  })

  it('inserts empty backticks on collapsed cursor', () => {
    const result = toggleCode('hello', { anchor: 2, head: 2 })
    expect(result.text).toBe('he``llo')
    expect(result.selection).toEqual({ anchor: 3, head: 3 })
  })
})

// --- toggleHeading -------------------------------------------------------

describe('toggleHeading', () => {
  it('adds heading marker to a plain line', () => {
    const result = toggleHeading('hello', { anchor: 2, head: 2 }, 1)
    expect(result.text).toBe('# hello')
    expect(result.selection.anchor).toBe(4)
  })

  it('removes heading marker when same level', () => {
    const result = toggleHeading('# hello', { anchor: 3, head: 3 }, 1)
    expect(result.text).toBe('hello')
    expect(result.selection.anchor).toBe(1)
  })

  it('changes heading level', () => {
    const result = toggleHeading('# hello', { anchor: 3, head: 3 }, 3)
    expect(result.text).toBe('### hello')
    expect(result.selection.anchor).toBe(5)
  })

  it('replaces existing block marker', () => {
    const result = toggleHeading('- item', { anchor: 3, head: 3 }, 2)
    expect(result.text).toBe('## item')
  })
})

// --- toggleBulletList ----------------------------------------------------

describe('toggleBulletList', () => {
  it('adds bullet marker', () => {
    const result = toggleBulletList('hello', { anchor: 2, head: 2 })
    expect(result.text).toBe('- hello')
  })

  it('removes existing bullet marker', () => {
    const result = toggleBulletList('- hello', { anchor: 3, head: 3 })
    expect(result.text).toBe('hello')
  })

  it('replaces ordered list marker with bullet', () => {
    const result = toggleBulletList('1. hello', { anchor: 4, head: 4 })
    expect(result.text).toBe('- hello')
  })

  it('replaces heading marker with bullet', () => {
    const result = toggleBulletList('# hello', { anchor: 3, head: 3 })
    expect(result.text).toBe('- hello')
  })
})

// --- toggleOrderedList ---------------------------------------------------

describe('toggleOrderedList', () => {
  it('adds ordered list marker', () => {
    const result = toggleOrderedList('hello', { anchor: 2, head: 2 })
    expect(result.text).toBe('1. hello')
  })

  it('removes existing ordered list marker', () => {
    const result = toggleOrderedList('1. hello', { anchor: 4, head: 4 })
    expect(result.text).toBe('hello')
  })

  it('replaces bullet with ordered list', () => {
    const result = toggleOrderedList('- hello', { anchor: 3, head: 3 })
    expect(result.text).toBe('1. hello')
  })
})

// --- toggleBlockquote ----------------------------------------------------

describe('toggleBlockquote', () => {
  it('adds blockquote marker', () => {
    const result = toggleBlockquote('hello', { anchor: 2, head: 2 })
    expect(result.text).toBe('> hello')
  })

  it('removes existing blockquote marker', () => {
    const result = toggleBlockquote('> hello', { anchor: 3, head: 3 })
    expect(result.text).toBe('hello')
  })

  it('replaces bullet with blockquote', () => {
    const result = toggleBlockquote('- hello', { anchor: 3, head: 3 })
    expect(result.text).toBe('> hello')
  })
})

// --- getActiveMarks ------------------------------------------------------

describe('Typemd.getActiveMarks', () => {
  let host: HTMLDivElement

  beforeEach(() => {
    host = document.createElement('div')
    document.body.appendChild(host)
  })

  afterEach(() => {
    host.remove()
  })

  it('detects bold at cursor', () => {
    const ed = new Typemd(host, { initialValue: '**bold** text' })
    ed.setSelection({ anchor: 3, head: 3 })
    expect(ed.getActiveMarks().has('bold')).toBe(true)
  })

  it('detects italic at cursor', () => {
    const ed = new Typemd(host, { initialValue: '*italic* text' })
    ed.setSelection({ anchor: 3, head: 3 })
    expect(ed.getActiveMarks().has('italic')).toBe(true)
  })

  it('detects inline code at cursor', () => {
    const ed = new Typemd(host, { initialValue: '`code` text' })
    ed.setSelection({ anchor: 2, head: 2 })
    expect(ed.getActiveMarks().has('code')).toBe(true)
  })

  it('detects heading1', () => {
    const ed = new Typemd(host, { initialValue: '# Heading' })
    ed.setSelection({ anchor: 3, head: 3 })
    expect(ed.getActiveMarks().has('heading1')).toBe(true)
  })

  it('detects heading2', () => {
    const ed = new Typemd(host, { initialValue: '## Heading' })
    ed.setSelection({ anchor: 4, head: 4 })
    expect(ed.getActiveMarks().has('heading2')).toBe(true)
  })

  it('detects bulletList', () => {
    const ed = new Typemd(host, { initialValue: '- item' })
    ed.setSelection({ anchor: 3, head: 3 })
    expect(ed.getActiveMarks().has('bulletList')).toBe(true)
  })

  it('detects orderedList', () => {
    const ed = new Typemd(host, { initialValue: '1. item' })
    ed.setSelection({ anchor: 4, head: 4 })
    expect(ed.getActiveMarks().has('orderedList')).toBe(true)
  })

  it('detects quote', () => {
    const ed = new Typemd(host, { initialValue: '> quoted' })
    ed.setSelection({ anchor: 3, head: 3 })
    expect(ed.getActiveMarks().has('quote')).toBe(true)
  })

  it('returns empty set for plain paragraph', () => {
    const ed = new Typemd(host, { initialValue: 'just text' })
    ed.setSelection({ anchor: 3, head: 3 })
    expect(ed.getActiveMarks().size).toBe(0)
  })
})

// --- exec with new commands ----------------------------------------------

describe('Typemd.exec new commands', () => {
  let host: HTMLDivElement

  beforeEach(() => {
    host = document.createElement('div')
    document.body.appendChild(host)
  })

  afterEach(() => {
    host.remove()
  })

  it('exec bold toggles formatting', () => {
    const ed = new Typemd(host, { initialValue: 'hello' })
    ed.setSelection({ anchor: 0, head: 5 })
    ed.exec('bold')
    expect(ed.getValue()).toBe('**hello**')
  })

  it('exec code toggles inline code', () => {
    const ed = new Typemd(host, { initialValue: 'hello' })
    ed.setSelection({ anchor: 0, head: 5 })
    ed.exec('code')
    expect(ed.getValue()).toBe('`hello`')
  })

  it('exec heading1 adds heading marker', () => {
    const ed = new Typemd(host, { initialValue: 'hello' })
    ed.setSelection({ anchor: 2, head: 2 })
    ed.exec('heading1')
    expect(ed.getValue()).toBe('# hello')
  })

  it('exec heading1 toggles off', () => {
    const ed = new Typemd(host, { initialValue: '# hello' })
    ed.setSelection({ anchor: 3, head: 3 })
    ed.exec('heading1')
    expect(ed.getValue()).toBe('hello')
  })

  it('exec bulletList adds bullet', () => {
    const ed = new Typemd(host, { initialValue: 'hello' })
    ed.setSelection({ anchor: 2, head: 2 })
    ed.exec('bulletList')
    expect(ed.getValue()).toBe('- hello')
  })

  it('exec orderedList adds ordered marker', () => {
    const ed = new Typemd(host, { initialValue: 'hello' })
    ed.setSelection({ anchor: 2, head: 2 })
    ed.exec('orderedList')
    expect(ed.getValue()).toBe('1. hello')
  })

  it('exec quote adds blockquote marker', () => {
    const ed = new Typemd(host, { initialValue: 'hello' })
    ed.setSelection({ anchor: 2, head: 2 })
    ed.exec('quote')
    expect(ed.getValue()).toBe('> hello')
  })
})

// --- WYSIWYG mode --------------------------------------------------------

describe('WYSIWYG mode', () => {
  let host: HTMLDivElement

  beforeEach(() => {
    host = document.createElement('div')
    document.body.appendChild(host)
  })

  afterEach(() => {
    host.remove()
  })

  it('sets data-mode attribute on surface', () => {
    const ed = new Typemd(host, { initialValue: '# Hello', mode: 'wysiwyg' })
    expect(ed['surface'].el.getAttribute('data-mode')).toBe('wysiwyg')
  })

  it('does not set data-mode in live mode', () => {
    const ed = new Typemd(host, { initialValue: '# Hello', mode: 'live' })
    expect(ed['surface'].el.getAttribute('data-mode')).toBeNull()
  })

  it('hides heading markers even when focused', () => {
    const ed = new Typemd(host, {
      initialValue: '# Hello\n\n**bold** text',
      mode: 'wysiwyg',
    })
    ed.focus()
    ed.setSelection({ anchor: 3, head: 3 })
    // Dispatch selectionchange to trigger update
    document.dispatchEvent(new Event('selectionchange'))
    // In WYSIWYG mode, the heading marker should be hidden (not dimmed)
    const inner = ed['surface'].el.querySelector('.typemd-inner')
    expect(inner?.querySelector('.typemd-dim')).toBeNull()
    expect(inner?.querySelector('.typemd-hidden')).toBeTruthy()
  })
})

// --- Toolbar -------------------------------------------------------------

describe('Toolbar', () => {
  let host: HTMLDivElement

  beforeEach(() => {
    host = document.createElement('div')
    document.body.appendChild(host)
  })

  afterEach(() => {
    host.remove()
  })

  it('creates toolbar when option is true', () => {
    new Typemd(host, { initialValue: 'hello', toolbar: true })
    const toolbar = host.querySelector('.typemd-toolbar')
    expect(toolbar).toBeTruthy()
  })

  it('does not create toolbar by default', () => {
    new Typemd(host, { initialValue: 'hello' })
    expect(host.querySelector('.typemd-toolbar')).toBeNull()
  })

  it('creates buttons for all commands', () => {
    new Typemd(host, { initialValue: 'hello', toolbar: true })
    const buttons = host.querySelectorAll('.typemd-toolbar-btn')
    expect(buttons.length).toBeGreaterThanOrEqual(10)
  })

  it('highlights bold button when cursor is in bold text', () => {
    const ed = new Typemd(host, {
      initialValue: '**bold** text',
      toolbar: true,
    })
    // getActiveMarks() drives the toolbar state — verify it detects bold.
    ed.setSelection({ anchor: 3, head: 3 })
    expect(ed.getActiveMarks().has('bold')).toBe(true)
    // Manually trigger toolbar state update (simulates selectionChange event).
    const toolbar = ed['toolbar']
    if (toolbar) toolbar.updateState()
    const boldBtn = host.querySelector<HTMLButtonElement>('.typemd-toolbar-btn')
    expect(boldBtn?.classList.contains('active')).toBe(true)
  })

  it('toolbar is destroyed with editor', () => {
    const ed = new Typemd(host, { initialValue: 'hello', toolbar: true })
    expect(host.querySelector('.typemd-toolbar')).toBeTruthy()
    ed.destroy()
    expect(host.querySelector('.typemd-toolbar')).toBeNull()
  })

  it('does not create toolbar in readOnly mode', () => {
    new Typemd(host, {
      initialValue: 'hello',
      toolbar: true,
      readOnly: true,
    })
    expect(host.querySelector('.typemd-toolbar')).toBeNull()
  })
})

// --- Context menu --------------------------------------------------------

describe('ContextMenu', () => {
  let host: HTMLDivElement

  beforeEach(() => {
    host = document.createElement('div')
    document.body.appendChild(host)
  })

  afterEach(() => {
    host.remove()
  })

  it('creates context menu element in document body', () => {
    const ed = new Typemd(host, {
      initialValue: 'hello',
      contextMenu: true,
    })
    const menu = document.querySelector('.typemd-context-menu')
    expect(menu).toBeTruthy()
    ed.destroy()
  })

  it('does not create context menu by default', () => {
    const ed = new Typemd(host, { initialValue: 'hello' })
    expect(document.querySelector('.typemd-context-menu')).toBeNull()
    ed.destroy()
  })

  it('is hidden by default', () => {
    const ed = new Typemd(host, {
      initialValue: 'hello',
      contextMenu: true,
    })
    const menu = document.querySelector<HTMLElement>('.typemd-context-menu')
    expect(menu?.style.display).toBe('none')
    ed.destroy()
  })

  it('is destroyed with editor', () => {
    const ed = new Typemd(host, {
      initialValue: 'hello',
      contextMenu: true,
    })
    ed.destroy()
    expect(document.querySelector('.typemd-context-menu')).toBeNull()
  })
})
