import { describe, expect, it } from 'vitest'
import { indentLine, outdentLine, continueList } from './line'
import type { EditorSelection } from '../model/types'

const sel = (anchor: number, head: number): EditorSelection => ({ anchor, head })

describe('indentLine', () => {
  it('indents a single line (collapsed cursor)', () => {
    const result = indentLine('hello', sel(2, 2))
    expect(result.text).toBe('  hello')
    expect(result.selection).toEqual(sel(4, 4))
  })

  it('indents the line containing the cursor when cursor is at end', () => {
    const result = indentLine('hello', sel(5, 5))
    expect(result.text).toBe('  hello')
    expect(result.selection).toEqual(sel(7, 7))
  })

  it('indents multiple lines covered by a selection', () => {
    const result = indentLine('a\nb\nc', sel(0, 4))
    expect(result.text).toBe('  a\n  b\nc')
    // anchor=0 shifts by 2 (line 0 indented), head=4 shifts by 4 (lines 0,1 indented)
    expect(result.selection).toEqual(sel(2, 8))
  })

  it('does not indent a line that starts at the selection end', () => {
    const result = indentLine('a\nb\nc', sel(0, 2))
    // selection [0,2) covers "a\n", which is line 0 only (line 1 starts at 2)
    expect(result.text).toBe('  a\nb\nc')
    expect(result.selection).toEqual(sel(2, 4))
  })

  it('preserves reversed selection direction', () => {
    const result = indentLine('hello', sel(5, 0))
    expect(result.text).toBe('  hello')
    expect(result.selection).toEqual(sel(7, 2))
  })
})

describe('outdentLine', () => {
  it('removes 2 leading spaces', () => {
    const result = outdentLine('  hello', sel(5, 5))
    expect(result.text).toBe('hello')
    expect(result.selection).toEqual(sel(3, 3))
  })

  it('removes 1 leading tab', () => {
    const result = outdentLine('\thello', sel(5, 5))
    expect(result.text).toBe('hello')
    expect(result.selection).toEqual(sel(4, 4))
  })

  it('removes only 1 space if only 1 is present', () => {
    const result = outdentLine(' hello', sel(4, 4))
    expect(result.text).toBe('hello')
    expect(result.selection).toEqual(sel(3, 3))
  })

  it('does nothing on a line without leading whitespace', () => {
    const result = outdentLine('hello', sel(2, 2))
    expect(result.text).toBe('hello')
    expect(result.selection).toEqual(sel(2, 2))
  })

  it('outdents multiple selected lines', () => {
    const result = outdentLine('  a\n  b\nc', sel(0, 7))
    expect(result.text).toBe('a\nb\nc')
    expect(result.selection).toEqual(sel(0, 3))
  })
})

describe('continueList', () => {
  describe('bullet lists', () => {
    it('continues a bullet list at end of line', () => {
      const result = continueList('- item', sel(6, 6))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('- item\n- ')
      expect(result!.selection).toEqual(sel(9, 9))
    })

    it('continues with same bullet marker (* )', () => {
      const result = continueList('* item', sel(6, 6))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('* item\n* ')
    })

    it('continues with same bullet marker (+ )', () => {
      const result = continueList('+ item', sel(6, 6))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('+ item\n+ ')
    })

    it('splits content at cursor position', () => {
      const result = continueList('- firstsecond', sel(7, 7))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('- first\n- second')
      expect(result!.selection).toEqual(sel(10, 10))
    })

    it('exits list when item is empty', () => {
      const result = continueList('- ', sel(2, 2))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('')
      expect(result!.selection).toEqual(sel(0, 0))
    })

    it('exits list when item has only whitespace', () => {
      const result = continueList('-   ', sel(4, 4))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('')
      expect(result!.selection).toEqual(sel(0, 0))
    })
  })

  describe('ordered lists', () => {
    it('continues an ordered list by incrementing the number', () => {
      const result = continueList('1. item', sel(7, 7))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('1. item\n2. ')
      expect(result!.selection).toEqual(sel(11, 11))
    })

    it('continues from a higher number', () => {
      const result = continueList('5. item', sel(7, 7))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('5. item\n6. ')
    })

    it('continues with ) separator', () => {
      const result = continueList('1) item', sel(7, 7))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('1) item\n2) ')
    })

    it('exits ordered list when item is empty', () => {
      const result = continueList('1. ', sel(3, 3))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('')
      expect(result!.selection).toEqual(sel(0, 0))
    })
  })

  describe('non-list contexts', () => {
    it('returns null for a paragraph', () => {
      const result = continueList('hello world', sel(5, 5))
      expect(result).toBeNull()
    })

    it('returns null for a heading', () => {
      const result = continueList('# Heading', sel(9, 9))
      expect(result).toBeNull()
    })

    it('returns null for a blockquote', () => {
      const result = continueList('> quote', sel(7, 7))
      expect(result).toBeNull()
    })

    it('returns null inside a code block', () => {
      const text = '```\n- not a list\n```'
      // cursor at end of "- not a list" line (position 15)
      const result = continueList(text, sel(15, 15))
      expect(result).toBeNull()
    })
  })

  describe('edge cases', () => {
    it('returns null when cursor is before the content area', () => {
      // Cursor at position 1 (between '-' and ' ')
      const result = continueList('- item', sel(1, 1))
      expect(result).toBeNull()
    })

    it('handles list item in the middle of text', () => {
      const text = 'intro\n- item\nmore'
      // cursor after 'item' (position 12, at the \n)
      const result = continueList(text, sel(12, 12))
      expect(result).not.toBeNull()
      expect(result!.text).toBe('intro\n- item\n- \nmore')
    })

    it('continues list with a selection', () => {
      // Select 'ello' in '- hello world', press Enter
      const result = continueList('- hello world', sel(3, 7))
      expect(result).not.toBeNull()
      // Replaces 'ello' with '\n- '
      expect(result!.text).toBe('- h\n-  world')
      expect(result!.selection).toEqual(sel(6, 6))
    })
  })
})
