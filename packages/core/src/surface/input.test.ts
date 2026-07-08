import { describe, expect, it } from 'vitest'
import { applyEdit, handleInput, wordBoundaryBack, wordBoundaryForward } from './input'

const caret = (p: number) => ({ start: p, end: p })

describe('applyEdit', () => {
  it('inserts at a caret', () => {
    expect(applyEdit('abc', 3, 3, '!')).toBe('abc!')
  })

  it('replaces a range', () => {
    expect(applyEdit('abc', 0, 2, 'X')).toBe('Xc')
  })

  it('deletes a range', () => {
    expect(applyEdit('abc', 1, 3, '')).toBe('a')
  })

  it('clamps out-of-bounds offsets', () => {
    expect(applyEdit('abc', -1, 10, 'X')).toBe('X')
  })

  it('treats a reversed range as the full selection', () => {
    // A backwards selection 3 -> 0 covers [0, 3), so it replaces everything.
    expect(applyEdit('abc', 3, 0, 'X')).toBe('X')
  })
})

describe('word boundaries', () => {
  it('wordBoundaryBack finds the start of the trailing word', () => {
    expect(wordBoundaryBack('hello world', 11)).toBe(6)
  })

  it('wordBoundaryBack skips trailing whitespace first', () => {
    expect(wordBoundaryBack('hello ', 6)).toBe(0)
  })

  it('wordBoundaryBack is a no-op at the start', () => {
    expect(wordBoundaryBack('hello', 0)).toBe(0)
  })

  it('wordBoundaryForward finds the end of the leading word', () => {
    expect(wordBoundaryForward('hello world', 0)).toBe(5)
  })

  it('wordBoundaryForward skips whitespace then the following word', () => {
    // Ctrl+Del before a space + word deletes both.
    expect(wordBoundaryForward(' hello', 0)).toBe(6)
  })

  it('wordBoundaryForward is a no-op at the end', () => {
    expect(wordBoundaryForward('hello', 5)).toBe(5)
  })
})

describe('handleInput', () => {
  it('inserts text at the caret', () => {
    const r = handleInput('hello', 'insertText', caret(5), '!')
    expect(r?.text).toBe('hello!')
    expect(r?.selection).toEqual({ anchor: 6, head: 6 })
  })

  it('inserts text replacing a selection', () => {
    const r = handleInput('hello', 'insertText', { start: 0, end: 5 }, 'hi')
    expect(r?.text).toBe('hi')
    expect(r?.selection.anchor).toBe(2)
  })

  it('inserts a paragraph as a newline', () => {
    const r = handleInput('abcd', 'insertParagraph', caret(2), null)
    expect(r?.text).toBe('ab\ncd')
    expect(r?.selection.anchor).toBe(3)
  })

  it('inserts a line break as a newline', () => {
    const r = handleInput('abcd', 'insertLineBreak', caret(4), null)
    expect(r?.text).toBe('abcd\n')
  })

  it('deletes one char backward', () => {
    const r = handleInput('abc', 'deleteContentBackward', caret(3), null)
    expect(r?.text).toBe('ab')
    expect(r?.selection.anchor).toBe(2)
  })

  it('deletes the selection when not collapsed (backward)', () => {
    const r = handleInput('abc', 'deleteContentBackward', { start: 1, end: 3 }, null)
    expect(r?.text).toBe('a')
    expect(r?.selection.anchor).toBe(1)
  })

  it('does not delete before the start', () => {
    const r = handleInput('abc', 'deleteContentBackward', caret(0), null)
    expect(r?.text).toBe('abc')
    expect(r?.selection.anchor).toBe(0)
  })

  it('deletes one char forward', () => {
    const r = handleInput('abc', 'deleteContentForward', caret(0), null)
    expect(r?.text).toBe('bc')
    expect(r?.selection.anchor).toBe(0)
  })

  it('does not delete past the end', () => {
    const r = handleInput('abc', 'deleteContentForward', caret(3), null)
    expect(r?.text).toBe('abc')
  })

  it('deletes a word backward', () => {
    const r = handleInput('hello world', 'deleteWordBackward', caret(11), null)
    expect(r?.text).toBe('hello ')
    expect(r?.selection.anchor).toBe(6)
  })

  it('deletes a word forward', () => {
    const r = handleInput('hello world', 'deleteWordForward', caret(0), null)
    expect(r?.text).toBe(' world')
  })

  it('pastes raw text', () => {
    const r = handleInput('abc', 'insertFromPaste', caret(3), 'XY')
    expect(r?.text).toBe('abcXY')
    expect(r?.selection.anchor).toBe(5)
  })

  it('cut deletes the selection', () => {
    const r = handleInput('hello', 'deleteByCut', { start: 1, end: 4 }, null)
    expect(r?.text).toBe('ho')
  })

  it('returns null for an unrecognized inputType', () => {
    expect(handleInput('abc', 'formatBold', caret(0), null)).toBeNull()
  })

  it('handles emoji as two UTF-16 code units (documented limitation)', () => {
    // '👋' is a surrogate pair: length 2 in UTF-16 code units.
    const r = handleInput('a👋b', 'deleteContentBackward', caret(4), null)
    expect(r?.text).toBe('a👋')
  })
})
