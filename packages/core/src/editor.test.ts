import { afterEach, describe, expect, it } from 'vitest'
import { Typemd } from './editor'

describe('Typemd', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('round-trips a value via setValue/getValue', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)

    const editor = new Typemd(host, { initialValue: '# Hello' })
    expect(editor.getValue()).toBe('# Hello')

    editor.setValue('**bold**')
    expect(editor.getValue()).toBe('**bold**')

    editor.destroy()
  })

  it('renders structured blocks without browser-generated soup', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)

    const editor = new Typemd(host, { initialValue: '' })
    const el = host.querySelector('.typemd') as HTMLElement
    const inner = host.querySelector('.typemd-inner') as HTMLElement

    el.dispatchEvent(
      new InputEvent('beforeinput', {
        inputType: 'insertText',
        data: 'hello\nworld',
        cancelable: true,
      }),
    )

    // Raw text is preserved exactly.
    expect(editor.getValue()).toBe('hello\nworld')
    expect(inner.textContent).toBe('hello\nworld')
    // No browser-generated <div> or <br> soup.
    expect(inner.querySelectorAll('div').length).toBe(0)
    expect(inner.querySelectorAll('br').length).toBe(0)

    editor.destroy()
  })

  it('prevents the browser default on every beforeinput', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)

    const editor = new Typemd(host, { initialValue: '' })
    const el = host.querySelector('.typemd') as HTMLElement

    const event = new InputEvent('beforeinput', {
      inputType: 'insertText',
      data: 'x',
      cancelable: true,
    })
    el.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)

    editor.destroy()
  })

  it('updates text via beforeinput insertText', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)

    const editor = new Typemd(host, { initialValue: '' })
    const el = host.querySelector('.typemd') as HTMLElement

    el.dispatchEvent(
      new InputEvent('beforeinput', {
        inputType: 'insertText',
        data: 'hi',
        cancelable: true,
      }),
    )

    expect(editor.getValue()).toBe('hi')
    editor.destroy()
  })

  it('handles backspace via beforeinput', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)

    // Empty editor; type "ab", then backspace once.
    const editor = new Typemd(host, { initialValue: '' })
    const el = host.querySelector('.typemd') as HTMLElement

    el.dispatchEvent(
      new InputEvent('beforeinput', {
        inputType: 'insertText',
        data: 'ab',
        cancelable: true,
      }),
    )
    // After inserting "ab" the caret is at 2; delete one char backward.
    editor.setSelection({ anchor: 2, head: 2 })
    el.dispatchEvent(
      new InputEvent('beforeinput', {
        inputType: 'deleteContentBackward',
        data: null,
        cancelable: true,
      }),
    )

    expect(editor.getValue()).toBe('a')
    editor.destroy()
  })

  it('dims markers on the cursor line when focused (reveal-on-focus)', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const editor = new Typemd(host, { initialValue: '# Hello' })

    // Unfocused: all markers hidden.
    expect(host.querySelector('.typemd-hidden')).toBeTruthy()
    expect(host.querySelector('.typemd-dim')).toBeNull()

    // Focus → cursor at end (position 7), on the heading line.
    // The # marker should be dimmed, not hidden.
    host.querySelector('.typemd')!.dispatchEvent(new Event('focus'))
    const dim = host.querySelector('.typemd-dim')
    expect(dim).toBeTruthy()
    expect(dim!.textContent).toBe('# ')
    expect(host.querySelector('.typemd-hidden')).toBeNull()

    editor.destroy()
  })

  it('hides all markers when unfocused (blur)', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const editor = new Typemd(host, { initialValue: '# Hello' })

    // Focus → markers dimmed.
    host.querySelector('.typemd')!.dispatchEvent(new Event('focus'))
    expect(host.querySelector('.typemd-dim')).toBeTruthy()
    expect(host.querySelector('.typemd-hidden')).toBeNull()

    // Blur → all markers hidden.
    host.querySelector('.typemd')!.dispatchEvent(new Event('blur'))
    expect(host.querySelector('.typemd-hidden')).toBeTruthy()
    expect(host.querySelector('.typemd-dim')).toBeNull()

    editor.destroy()
  })

  it('does not re-render during range selection (drag)', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const editor = new Typemd(host, { initialValue: '# Hello\n\n# World' })
    host.querySelector('.typemd')!.dispatchEvent(new Event('focus'))

    // Focused cursor at end (position 14) → line 3 (# World) dimmed.
    let dims = host.querySelectorAll('.typemd-dim')
    expect(dims.length).toBe(1)
    const dimBefore = dims[0]!.textContent

    // Simulate a range selection (drag) covering part of the text.
    // The DOM should NOT be re-rendered — dim state stays the same.
    const inner = host.querySelector('.typemd-inner') as HTMLElement
    const sel = window.getSelection()!
    const range = document.createRange()
    // Select from the start of the inner container to a few chars in.
    const firstText = inner.querySelector('.typemd-dim')!.firstChild!
    range.setStart(firstText, 0)
    range.setEnd(firstText, 2)
    sel.removeAllRanges()
    sel.addRange(range)

    document.dispatchEvent(new Event('selectionchange'))

    // DOM should be unchanged — no re-render happened for the range.
    dims = host.querySelectorAll('.typemd-dim')
    expect(dims.length).toBe(1)
    expect(dims[0]!.textContent).toBe(dimBefore)

    editor.destroy()
  })

  it('does not re-render when cursor moves within the same line', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const editor = new Typemd(host, { initialValue: '# Hello World' })
    host.querySelector('.typemd')!.dispatchEvent(new Event('focus'))

    // Cursor at end (position 12), on the heading line.
    const inner = host.querySelector('.typemd-inner') as HTMLElement

    // Move cursor to position 5 (still on the same line) via setSelection.
    editor.setSelection({ anchor: 5, head: 5 })

    // Capture DOM state.
    const htmlBefore = inner.innerHTML

    // Dispatch selectionchange — should skip re-render (same line).
    document.dispatchEvent(new Event('selectionchange'))

    // DOM should be identical — no re-render.
    expect(inner.innerHTML).toBe(htmlBefore)

    editor.destroy()
  })

  it('re-renders when cursor crosses to a different line', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const editor = new Typemd(host, { initialValue: '# Hello\n\nWorld' })
    host.querySelector('.typemd')!.dispatchEvent(new Event('focus'))

    // Focused cursor at end (position 12), on the "World" line (paragraph).
    // Heading marker # is hidden (cursor not on heading line).
    expect(host.querySelector('.typemd-hidden')).toBeTruthy()
    expect(host.querySelector('.typemd-dim')).toBeNull()

    // Simulate a user clicking on the heading line by setting the
    // DOM selection directly (NOT via editor.setSelection, which would
    // update this.selection and make the handler skip).
    const heading = host.querySelector('[data-block="heading"]') as HTMLElement
    const helloNode = Array.from(heading.childNodes).find(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent === 'Hello',
    ) as Text
    const sel = window.getSelection()!
    const range = document.createRange()
    range.setStart(helloNode, 1) // source position 3
    range.setEnd(helloNode, 1)
    sel.removeAllRanges()
    sel.addRange(range)

    document.dispatchEvent(new Event('selectionchange'))

    // Now heading marker should be dimmed, not hidden.
    const dim = host.querySelector('.typemd-dim')
    expect(dim).toBeTruthy()
    expect(dim!.textContent).toBe('# ')
    expect(host.querySelector('.typemd-hidden')).toBeNull()

    editor.destroy()
  })

  it('dims markers on all lines covered by a range selection', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const editor = new Typemd(host, { initialValue: '# Heading\n\n**bold**' })
    host.querySelector('.typemd')!.dispatchEvent(new Event('focus'))

    // Cursor starts at end (position 16), on the **bold** line.
    // Only **bold** markers should be dimmed, heading # should be hidden.
    expect(host.querySelectorAll('.typemd-dim').length).toBe(2) // **bold** has 2 markers
    expect(host.querySelector('.typemd-hidden')).toBeTruthy() // # is hidden

    // Simulate a keyboard range selection spanning both lines
    // (e.g., Ctrl+A or shift+click). Set DOM selection directly
    // so this.selection is NOT updated.
    const inner = host.querySelector('.typemd-inner') as HTMLElement
    const heading = inner.querySelector('[data-block="heading"]') as HTMLElement
    const headingText = Array.from(heading.childNodes).find(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent === 'Heading',
    ) as Text
    const para = inner.querySelector('[data-block="paragraph"]') as HTMLElement
    const bold = para.querySelector('strong')!
    const boldText = bold.firstChild as Text

    const sel = window.getSelection()!
    const range = document.createRange()
    range.setStart(headingText, 0)
    range.setEnd(boldText, boldText.length)
    sel.removeAllRanges()
    sel.addRange(range)

    document.dispatchEvent(new Event('selectionchange'))

    // Both lines' markers should now be dimmed.
    const dims = host.querySelectorAll('.typemd-dim')
    expect(dims.length).toBe(3) // # marker + both ** markers
    expect(host.querySelector('.typemd-hidden')).toBeNull()

    editor.destroy()
  })

  it('defers re-render during drag, updates on mouseup', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const editor = new Typemd(host, { initialValue: '# Heading\n\n**bold**' })
    const el = host.querySelector('.typemd') as HTMLElement
    el.dispatchEvent(new Event('focus'))

    // Cursor starts at end (position 16), on the **bold** line.
    const dimsBefore = host.querySelectorAll('.typemd-dim').length

    // Start a drag.
    el.dispatchEvent(new Event('mousedown'))

    // Set a range selection covering both lines.
    const inner = host.querySelector('.typemd-inner') as HTMLElement
    const heading = inner.querySelector('[data-block="heading"]') as HTMLElement
    const headingText = Array.from(heading.childNodes).find(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent === 'Heading',
    ) as Text
    const para = inner.querySelector('[data-block="paragraph"]') as HTMLElement
    const bold = para.querySelector('strong')!
    const boldText = bold.firstChild as Text

    const sel = window.getSelection()!
    const range = document.createRange()
    range.setStart(headingText, 0)
    range.setEnd(boldText, boldText.length)
    sel.removeAllRanges()
    sel.addRange(range)

    document.dispatchEvent(new Event('selectionchange'))

    // During drag: no re-render — dim count unchanged.
    expect(host.querySelectorAll('.typemd-dim').length).toBe(dimsBefore)

    // End the drag.
    document.dispatchEvent(new Event('mouseup'))

    // After mouseup: re-render — both lines' markers dimmed.
    const dims = host.querySelectorAll('.typemd-dim')
    expect(dims.length).toBe(3) // # + both **
    expect(host.querySelector('.typemd-hidden')).toBeNull()

    editor.destroy()
  })

  it('fires onChange and syncs a host textarea', () => {
    const textarea = document.createElement('textarea')
    textarea.value = ''
    document.body.appendChild(textarea)

    let last = ''
    const editor = Typemd.mount(textarea, {
      onChange: (md) => {
        last = md
      },
    })
    const el = document.querySelector('.typemd') as HTMLElement

    el.dispatchEvent(
      new InputEvent('beforeinput', {
        inputType: 'insertText',
        data: 'typed',
        cancelable: true,
      }),
    )

    expect(last).toBe('typed')
    expect(textarea.value).toBe('typed')
    editor.destroy()
  })

  it('throws when mount() cannot find the target', () => {
    expect(() => Typemd.mount('#does-not-exist')).toThrow()
  })
})
