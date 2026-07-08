import { describe, expect, it } from 'vitest'
import { toggleBold, toggleItalic, insertLink } from './format'
import type { EditorSelection } from '../model/types'

const sel = (anchor: number, head: number): EditorSelection => ({ anchor, head })

describe('toggleBold', () => {
  describe('collapsed cursor', () => {
    it('inserts empty ** ** and places caret between', () => {
      const result = toggleBold('hello', sel(2, 2))
      expect(result.text).toBe('he****llo')
      expect(result.selection).toEqual(sel(4, 4))
    })

    it('works at start of text', () => {
      const result = toggleBold('hello', sel(0, 0))
      expect(result.text).toBe('****hello')
      expect(result.selection).toEqual(sel(2, 2))
    })

    it('works at end of text', () => {
      const result = toggleBold('hello', sel(5, 5))
      expect(result.text).toBe('hello****')
      expect(result.selection).toEqual(sel(7, 7))
    })
  })

  describe('wrapping a selection', () => {
    it('wraps selection with **', () => {
      const result = toggleBold('hello', sel(0, 5))
      expect(result.text).toBe('**hello**')
      expect(result.selection).toEqual(sel(2, 7))
    })

    it('wraps partial selection', () => {
      const result = toggleBold('hello world', sel(0, 5))
      expect(result.text).toBe('**hello** world')
      expect(result.selection).toEqual(sel(2, 7))
    })
  })

  describe('unwrapping', () => {
    it('unwraps when markers are just outside selection', () => {
      // Text: **bold**, selection [2, 6) → "bold"
      const result = toggleBold('**bold**', sel(2, 6))
      expect(result.text).toBe('bold')
      expect(result.selection).toEqual(sel(0, 4))
    })

    it('unwraps when markers are inside selection', () => {
      // Text: **bold**, selection [0, 8) → "**bold**"
      const result = toggleBold('**bold**', sel(0, 8))
      expect(result.text).toBe('bold')
      expect(result.selection).toEqual(sel(0, 4))
    })

    it('unwraps at start of text', () => {
      const result = toggleBold('**bold** rest', sel(2, 6))
      expect(result.text).toBe('bold rest')
      expect(result.selection).toEqual(sel(0, 4))
    })
  })

  describe('reversed selection', () => {
    it('handles reversed anchor/head', () => {
      const result = toggleBold('hello', sel(5, 0))
      expect(result.text).toBe('**hello**')
      expect(result.selection).toEqual(sel(7, 2))
    })
  })
})

describe('toggleItalic', () => {
  it('inserts empty * * at collapsed cursor', () => {
    const result = toggleItalic('hello', sel(2, 2))
    expect(result.text).toBe('he**llo')
    expect(result.selection).toEqual(sel(3, 3))
  })

  it('wraps selection with *', () => {
    const result = toggleItalic('hello', sel(0, 5))
    expect(result.text).toBe('*hello*')
    expect(result.selection).toEqual(sel(1, 6))
  })

  it('unwraps when markers are just outside selection', () => {
    const result = toggleItalic('*italic*', sel(1, 7))
    expect(result.text).toBe('italic')
    expect(result.selection).toEqual(sel(0, 6))
  })

  it('unwraps when markers are inside selection', () => {
    const result = toggleItalic('*italic*', sel(0, 8))
    expect(result.text).toBe('italic')
    expect(result.selection).toEqual(sel(0, 6))
  })
})

describe('insertLink', () => {
  describe('collapsed cursor', () => {
    it('inserts []() with caret inside brackets', () => {
      const result = insertLink('hello', sel(2, 2))
      expect(result.text).toBe('he[]()llo')
      expect(result.selection).toEqual(sel(3, 3))
    })

    it('works at start of text', () => {
      const result = insertLink('hello', sel(0, 0))
      expect(result.text).toBe('[]()hello')
      expect(result.selection).toEqual(sel(1, 1))
    })

    it('works at end of text', () => {
      const result = insertLink('hello', sel(5, 5))
      expect(result.text).toBe('hello[]()')
      expect(result.selection).toEqual(sel(6, 6))
    })
  })

  describe('range selection', () => {
    it('wraps selection as [selection]() with caret on URL', () => {
      const result = insertLink('hello', sel(0, 5))
      expect(result.text).toBe('[hello]()')
      expect(result.selection).toEqual(sel(8, 8))
    })

    it('wraps partial selection', () => {
      const result = insertLink('hello world', sel(0, 5))
      expect(result.text).toBe('[hello]() world')
      expect(result.selection).toEqual(sel(8, 8))
    })

    it('handles reversed selection', () => {
      const result = insertLink('hello', sel(5, 0))
      expect(result.text).toBe('[hello]()')
      expect(result.selection).toEqual(sel(8, 8))
    })
  })
})
