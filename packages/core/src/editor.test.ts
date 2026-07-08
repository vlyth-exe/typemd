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

  it('dims markers on the cursor line (reveal-on-focus)', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const editor = new Typemd(host, { initialValue: '# Hello' })

    // Initial selection is at end of text (position 7), on the heading line.
    // The # marker should be dimmed, not hidden.
    const dim = host.querySelector('.typemd-dim')
    expect(dim).toBeTruthy()
    expect(dim!.textContent).toBe('# ')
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
