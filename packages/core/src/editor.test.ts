import { describe, expect, it } from 'vitest'
import { Typemd } from './editor'

describe('Typemd', () => {
  it('round-trips a value via setValue/getValue', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)

    const editor = new Typemd(host, { initialValue: '# Hello' })
    expect(editor.getValue()).toBe('# Hello')

    editor.setValue('**bold**')
    expect(editor.getValue()).toBe('**bold**')

    editor.destroy()
    host.remove()
  })

  it('throws when mount() cannot find the target', () => {
    expect(() => Typemd.mount('#does-not-exist')).toThrow()
  })
})
