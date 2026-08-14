import { afterEach, describe, expect, it, vi } from 'vitest'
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

  it('preserves backward (upward) selection across re-renders', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const editor = new Typemd(host, { initialValue: '# Heading\n\n**bold**' })
    const el = host.querySelector('.typemd') as HTMLElement
    el.dispatchEvent(new Event('focus'))

    // Simulate an upward selection: start at the bold line, drag up to heading.
    const inner = host.querySelector('.typemd-inner') as HTMLElement
    const heading = inner.querySelector('[data-block="heading"]') as HTMLElement
    const headingText = Array.from(heading.childNodes).find(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent === 'Heading',
    ) as Text
    const para = inner.querySelector('[data-block="paragraph"]') as HTMLElement
    const bold = para.querySelector('strong')!
    const boldText = bold.firstChild as Text

    // Set a backward selection: anchor at boldText end, focus at headingText start.
    const sel = window.getSelection()!
    sel.removeAllRanges()
    sel.collapse(boldText, boldText.length)
    sel.extend(headingText, 0)

    // Verify the selection is indeed backward.
    expect(sel.anchorNode).toBe(boldText)
    expect(sel.focusNode).toBe(headingText)

    // Trigger selectionchange → update → setSelection.
    document.dispatchEvent(new Event('selectionchange'))

    // After re-render, the selection direction should be preserved.
    // The source offsets: bold text ends at ~16, heading starts at ~2.
    const after = editor.getSelection()
    expect(after.anchor).toBeGreaterThan(after.head)

    // Both lines' markers should be dimmed (range covers both).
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

  // --- Phase 5: Commands, Clipboard, History -----------------------------

  describe('format toggles via keydown', () => {
    it('Cmd+B wraps selection with **', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 0, head: 5 })
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', metaKey: true, cancelable: true }))

      expect(editor.getValue()).toBe('**hello**')
      editor.destroy()
    })

    it('Cmd+B unwraps **bold**', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '**bold**' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 2, head: 6 })
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', metaKey: true, cancelable: true }))

      expect(editor.getValue()).toBe('bold')
      editor.destroy()
    })

    it('Ctrl+I wraps selection with *', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 0, head: 5 })
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', ctrlKey: true, cancelable: true }))

      expect(editor.getValue()).toBe('*hello*')
      editor.destroy()
    })

    it('Cmd+K inserts link template with selection', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 0, head: 5 })
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, cancelable: true }))

      expect(editor.getValue()).toBe('[hello]()')
      editor.destroy()
    })
  })

  describe('indent / outdent via Tab', () => {
    it('Tab indents the current line', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 2, head: 2 })
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }))

      expect(editor.getValue()).toBe('  hello')
      editor.destroy()
    })

    it('Shift+Tab outdents', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '  hello' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 5, head: 5 })
      el.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true }),
      )

      expect(editor.getValue()).toBe('hello')
      editor.destroy()
    })
  })

  describe('Enter in list', () => {
    it('Enter continues a bullet list', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '- item' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 6, head: 6 })
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))

      expect(editor.getValue()).toBe('- item\n- ')
      editor.destroy()
    })

    it('Enter continues an ordered list by incrementing', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '1. item' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 7, head: 7 })
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))

      expect(editor.getValue()).toBe('1. item\n2. ')
      editor.destroy()
    })

    it('Enter on empty list item exits the list', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '- ' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 2, head: 2 })
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))

      expect(editor.getValue()).toBe('')
      editor.destroy()
    })

    it('Enter in a non-list inserts a newline via beforeinput', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 5, head: 5 })
      // Keydown should NOT preventDefault (continueList returns null),
      // so beforeinput fires and inserts \n.
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))
      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertParagraph',
          cancelable: true,
        }),
      )

      expect(editor.getValue()).toBe('hello\n')
      editor.destroy()
    })
  })

  describe('undo / redo', () => {
    it('Cmd+Z undoes the last edit', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })
      const el = host.querySelector('.typemd') as HTMLElement

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'hello',
          cancelable: true,
        }),
      )
      expect(editor.getValue()).toBe('hello')

      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, cancelable: true }))
      expect(editor.getValue()).toBe('')
      editor.destroy()
    })

    it('Cmd+Shift+Z redoes', () => {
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
      // Undo
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, cancelable: true }))
      expect(editor.getValue()).toBe('')
      // Redo
      el.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'z', metaKey: true, shiftKey: true, cancelable: true }),
      )
      expect(editor.getValue()).toBe('hi')
      editor.destroy()
    })

    it('undo restores cursor position', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })
      const el = host.querySelector('.typemd') as HTMLElement

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'hello',
          cancelable: true,
        }),
      )
      // After typing, cursor is at position 5.
      expect(editor.getSelection()).toEqual({ anchor: 5, head: 5 })

      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, cancelable: true }))
      // After undo, cursor should be at position 0.
      expect(editor.getSelection()).toEqual({ anchor: 0, head: 0 })
      editor.destroy()
    })

    it('undo restores pre-edit cursor, not previous post-edit position', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(2024, 0, 1))

      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })
      const el = host.querySelector('.typemd') as HTMLElement

      // Type "hello" → cursor at 5
      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'hello',
          cancelable: true,
        }),
      )
      expect(editor.getSelection()).toEqual({ anchor: 5, head: 5 })

      // Advance past the coalescing window so the next edit is a new undo step.
      vi.advanceTimersByTime(500)

      // Move cursor to position 2 (not recorded in history).
      editor.setSelection({ anchor: 2, head: 2 })

      // Type "X" → text becomes "heXllo", cursor at 3
      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'X',
          cancelable: true,
        }),
      )
      expect(editor.getValue()).toBe('heXllo')
      expect(editor.getSelection()).toEqual({ anchor: 3, head: 3 })

      // Undo → cursor should be at 2 (pre-edit), not 5 (previous post-edit)
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, cancelable: true }))
      expect(editor.getValue()).toBe('hello')
      expect(editor.getSelection()).toEqual({ anchor: 2, head: 2 })

      editor.destroy()
      vi.useRealTimers()
    })

    it('setValue resets undo history', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello' })
      const el = host.querySelector('.typemd') as HTMLElement

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: '!',
          cancelable: true,
        }),
      )

      editor.setValue('new content')

      // Undo should not go back to the old content.
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, cancelable: true }))
      expect(editor.getValue()).toBe('new content')
      editor.destroy()
    })
  })

  describe('exec() programmatic API', () => {
    it('exec("bold") wraps selection', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello' })

      editor.setSelection({ anchor: 0, head: 5 })
      editor.exec('bold')

      expect(editor.getValue()).toBe('**hello**')
      editor.destroy()
    })

    it('exec("undo") / exec("redo")', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })

      editor.exec('bold')
      // Text is now ****, cursor at 2
      expect(editor.getValue()).toBe('****')

      editor.exec('undo')
      expect(editor.getValue()).toBe('')

      editor.exec('redo')
      expect(editor.getValue()).toBe('****')
      editor.destroy()
    })
  })

  describe('clipboard', () => {
    // jsdom 24 does not define ClipboardEvent, so we create a plain Event
    // with a mocked clipboardData.
    function createClipboardEvent(type: 'copy' | 'cut'): Event {
      const event = new Event(type, { cancelable: true })
      const data: Record<string, string> = {}
      Object.defineProperty(event, 'clipboardData', {
        value: {
          setData: (mime: string, value: string) => {
            data[mime] = value
          },
          getData: (mime: string) => data[mime] ?? '',
        },
        configurable: true,
      })
      return event
    }

    function getClipboardData(event: Event): { getData: (mime: string) => string } {
      return (event as unknown as { clipboardData: { getData: (mime: string) => string } })
        .clipboardData
    }

    it('copy sets text/plain to the selected markdown', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '**bold** and normal' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 0, head: 8 }) // "**bold**"
      const event = createClipboardEvent('copy')
      el.dispatchEvent(event)

      expect(event.defaultPrevented).toBe(true)
      expect(getClipboardData(event).getData('text/plain')).toBe('**bold**')
      editor.destroy()
    })

    it('copy sets text/html to rendered HTML', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '**bold**' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 0, head: 8 })
      const event = createClipboardEvent('copy')
      el.dispatchEvent(event)

      const html = getClipboardData(event).getData('text/html')
      expect(html).toBeTruthy()
      // The rendered HTML should contain a <strong> element.
      expect(html).toContain('<strong')
      editor.destroy()
    })

    it('cut deletes the selection after copying', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello world' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 0, head: 5 }) // "hello"
      const event = createClipboardEvent('cut')
      el.dispatchEvent(event)

      expect(getClipboardData(event).getData('text/plain')).toBe('hello')
      expect(editor.getValue()).toBe(' world')
      editor.destroy()
    })

    it('copy on collapsed selection does nothing', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello' })
      const el = host.querySelector('.typemd') as HTMLElement

      editor.setSelection({ anchor: 2, head: 2 })
      const event = createClipboardEvent('copy')
      el.dispatchEvent(event)

      expect(getClipboardData(event).getData('text/plain')).toBe('')
      editor.destroy()
    })
  })

  // --- Phase 6: Public API & <textarea> Mounting ------------------------

  describe('on() / off() event API', () => {
    it('on("change", cb) fires when text changes', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })
      const el = host.querySelector('.typemd') as HTMLElement

      let last = ''
      editor.on('change', (md: string) => {
        last = md
      })

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'hello',
          cancelable: true,
        }),
      )

      expect(last).toBe('hello')
      editor.destroy()
    })

    it('on() returns an unsubscribe function', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })
      const el = host.querySelector('.typemd') as HTMLElement

      let count = 0
      const unsub = editor.on('change', () => {
        count++
      })

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'a',
          cancelable: true,
        }),
      )
      expect(count).toBe(1)

      unsub()

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'b',
          cancelable: true,
        }),
      )
      expect(count).toBe(1)
      editor.destroy()
    })

    it('off() removes a listener', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })
      const el = host.querySelector('.typemd') as HTMLElement

      let count = 0
      const cb = () => {
        count++
      }
      editor.on('change', cb)

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'a',
          cancelable: true,
        }),
      )
      expect(count).toBe(1)

      editor.off('change', cb)

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'b',
          cancelable: true,
        }),
      )
      expect(count).toBe(1)
      editor.destroy()
    })

    it('multiple listeners on the same event all fire', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })
      const el = host.querySelector('.typemd') as HTMLElement

      let a = 0
      let b = 0
      editor.on('change', () => {
        a++
      })
      editor.on('change', () => {
        b++
      })

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'x',
          cancelable: true,
        }),
      )

      expect(a).toBe(1)
      expect(b).toBe(1)
      editor.destroy()
    })

    it('option callback and on() listener coexist', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)

      let optionCount = 0
      let listenerCount = 0
      const editor = new Typemd(host, {
        initialValue: '',
        onChange: () => {
          optionCount++
        },
      })
      editor.on('change', () => {
        listenerCount++
      })
      const el = host.querySelector('.typemd') as HTMLElement

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'x',
          cancelable: true,
        }),
      )

      expect(optionCount).toBe(1)
      expect(listenerCount).toBe(1)
      editor.destroy()
    })

    it('on("focus", cb) fires on focus', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })

      let focused = false
      editor.on('focus', () => {
        focused = true
      })

      host.querySelector('.typemd')!.dispatchEvent(new Event('focus'))

      expect(focused).toBe(true)
      editor.destroy()
    })

    it('on("blur", cb) fires on blur', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })

      let blurred = false
      editor.on('blur', () => {
        blurred = true
      })

      const el = host.querySelector('.typemd') as HTMLElement
      el.dispatchEvent(new Event('focus'))
      el.dispatchEvent(new Event('blur'))

      expect(blurred).toBe(true)
      editor.destroy()
    })

    it('on("selectionChange", cb) fires on selection change', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello' })
      const el = host.querySelector('.typemd') as HTMLElement
      el.dispatchEvent(new Event('focus'))

      let received: { anchor: number; head: number } | null = null
      editor.on('selectionChange', (sel) => {
        received = sel
      })

      // Set DOM selection directly so this.selection stays at its
      // post-focus value (5), giving onSelectionChange a real diff to detect.
      const para = host.querySelector('[data-block="paragraph"]') as HTMLElement
      const textNode = para.firstChild as Text
      const sel = window.getSelection()!
      sel.removeAllRanges()
      sel.collapse(textNode, 2)

      document.dispatchEvent(new Event('selectionchange'))

      expect(received).not.toBeNull()
      expect(received!.anchor).toBe(2)
      editor.destroy()
    })
  })

  describe('placeholder', () => {
    it('shows placeholder attribute when text is empty', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '', placeholder: 'Type here...' })
      const el = host.querySelector('.typemd') as HTMLElement

      expect(el.hasAttribute('data-placeholder')).toBe(true)
      expect(el.getAttribute('data-placeholder')).toBe('Type here...')
      expect(el.hasAttribute('data-empty')).toBe(true)

      editor.destroy()
    })

    it('hides placeholder when text is non-empty', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello', placeholder: 'Type here...' })
      const el = host.querySelector('.typemd') as HTMLElement

      expect(el.hasAttribute('data-empty')).toBe(false)

      editor.destroy()
    })

    it('toggles placeholder when text becomes empty again', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '', placeholder: 'Type here...' })
      const el = host.querySelector('.typemd') as HTMLElement

      expect(el.hasAttribute('data-empty')).toBe(true)

      editor.setValue('hello')
      expect(el.hasAttribute('data-empty')).toBe(false)

      editor.setValue('')
      expect(el.hasAttribute('data-empty')).toBe(true)

      editor.destroy()
    })

    it('does not set data-placeholder when option is absent', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: '' })
      const el = host.querySelector('.typemd') as HTMLElement

      expect(el.hasAttribute('data-placeholder')).toBe(false)

      editor.destroy()
    })
  })

  describe('Typemd.version', () => {
    it('returns a version string', () => {
      expect(typeof Typemd.version).toBe('string')
      expect(Typemd.version).toMatch(/^\d+\.\d+\.\d+/)
    })
  })

  describe('setValue with silent option', () => {
    it('fires onChange by default', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)

      let last = ''
      const editor = new Typemd(host, { initialValue: '' })
      editor.on('change', (md: string) => {
        last = md
      })

      editor.setValue('new content')

      expect(last).toBe('new content')
      editor.destroy()
    })

    it('does not fire onChange when silent: true', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)

      let count = 0
      const editor = new Typemd(host, { initialValue: '' })
      editor.on('change', () => {
        count++
      })

      editor.setValue('new content', { silent: true })

      expect(count).toBe(0)
      expect(editor.getValue()).toBe('new content')
      editor.destroy()
    })

    it('always syncs textarea even when silent', () => {
      const textarea = document.createElement('textarea')
      textarea.value = ''
      document.body.appendChild(textarea)

      const editor = Typemd.mount(textarea, { initialValue: '' })

      editor.setValue('synced', { silent: true })

      expect(textarea.value).toBe('synced')
      editor.destroy()
    })
  })

  describe('readOnly mode', () => {
    it('prevents input when readOnly is true', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello', readOnly: true })
      const el = host.querySelector('.typemd') as HTMLElement

      el.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertText',
          data: 'x',
          cancelable: true,
        }),
      )

      expect(editor.getValue()).toBe('hello')
      editor.destroy()
    })

    it('sets contentEditable to false', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const editor = new Typemd(host, { initialValue: 'hello', readOnly: true })
      const el = host.querySelector('.typemd') as HTMLElement

      expect(el.contentEditable).toBe('false')
      editor.destroy()
    })
  })

  describe('destroy() restores original element', () => {
    it('restores textarea visibility after destroy', () => {
      const textarea = document.createElement('textarea')
      textarea.value = 'original'
      document.body.appendChild(textarea)

      const editor = Typemd.mount(textarea, {})

      expect(textarea.hidden).toBe(true)

      editor.destroy()

      expect(textarea.hidden).toBe(false)
      expect(textarea.value).toBe('original')
    })

    it('removes the editor DOM after destroy', () => {
      const host = document.createElement('div')
      document.body.appendChild(host)

      const editor = new Typemd(host, { initialValue: 'hello' })

      expect(host.querySelector('.typemd')).toBeTruthy()

      editor.destroy()

      expect(host.querySelector('.typemd')).toBeNull()
    })
  })
})
