import { beforeEach, describe, expect, it, vi } from 'vitest'
import { History, type HistorySnapshot } from './history'

const snap = (text: string, anchor = 0, head = 0): HistorySnapshot => ({
  text,
  selection: { anchor, head },
})

describe('History', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2024, 0, 1))
  })

  describe('basic push / undo / redo', () => {
    it('starts with no undo history', () => {
      const h = new History(snap('hello', 5, 5))
      expect(h.canUndo()).toBe(false)
      expect(h.canRedo()).toBe(false)
      expect(h.undo()).toBeNull()
      expect(h.redo()).toBeNull()
    })

    it('pushes and undoes a single edit', () => {
      const h = new History(snap('', 0, 0))
      h.push(snap('a', 1, 1), 'insertText')

      expect(h.canUndo()).toBe(true)
      expect(h.undo()).toEqual(snap('', 0, 0))
      expect(h.canUndo()).toBe(false)
    })

    it('redoes after undo', () => {
      const h = new History(snap('', 0, 0))
      h.push(snap('a', 1, 1), 'insertText')

      h.undo()
      expect(h.canRedo()).toBe(true)
      expect(h.redo()).toEqual(snap('a', 1, 1))
      expect(h.canRedo()).toBe(false)
    })

    it('pushes multiple edits and undoes them in reverse order', () => {
      const h = new History(snap('', 0, 0))
      vi.advanceTimersByTime(1000)
      h.push(snap('a', 1, 1), 'insertText')
      vi.advanceTimersByTime(1000)
      h.push(snap('ab', 2, 2), 'insertText')
      vi.advanceTimersByTime(1000)
      h.push(snap('abc', 3, 3), 'insertText')

      expect(h.undo()).toEqual(snap('ab', 2, 2))
      expect(h.undo()).toEqual(snap('a', 1, 1))
      expect(h.undo()).toEqual(snap('', 0, 0))
      expect(h.undo()).toBeNull()
    })
  })

  describe('coalescing', () => {
    it('coalesces consecutive insertText within 400ms', () => {
      const h = new History(snap('', 0, 0))
      h.push(snap('a', 1, 1), 'insertText')
      vi.advanceTimersByTime(100)
      h.push(snap('ab', 2, 2), 'insertText')
      vi.advanceTimersByTime(100)
      h.push(snap('abc', 3, 3), 'insertText')

      // One undo step should revert all three.
      expect(h.undo()).toEqual(snap('', 0, 0))
      expect(h.canUndo()).toBe(false)
    })

    it('coalesces consecutive deleteContentBackward', () => {
      const h = new History(snap('abc', 3, 3))
      h.push(snap('ab', 2, 2), 'deleteContentBackward')
      vi.advanceTimersByTime(50)
      h.push(snap('a', 1, 1), 'deleteContentBackward')

      expect(h.undo()).toEqual(snap('abc', 3, 3))
    })

    it('breaks coalescing after 400ms', () => {
      const h = new History(snap('', 0, 0))
      h.push(snap('a', 1, 1), 'insertText')
      vi.advanceTimersByTime(500)
      h.push(snap('ab', 2, 2), 'insertText')

      // Two separate undo entries.
      expect(h.undo()).toEqual(snap('a', 1, 1))
      expect(h.undo()).toEqual(snap('', 0, 0))
    })

    it('breaks coalescing when kind changes', () => {
      const h = new History(snap('ab', 2, 2))
      h.push(snap('a', 1, 1), 'deleteContentBackward')
      vi.advanceTimersByTime(50)
      h.push(snap('ac', 2, 2), 'insertText')

      expect(h.undo()).toEqual(snap('a', 1, 1))
      expect(h.undo()).toEqual(snap('ab', 2, 2))
    })

    it('never coalesces structure-changing edits (insertParagraph)', () => {
      const h = new History(snap('', 0, 0))
      h.push(snap('a', 1, 1), 'insertText')
      vi.advanceTimersByTime(50)
      h.push(snap('a\n', 2, 2), 'insertParagraph')
      vi.advanceTimersByTime(50)
      h.push(snap('a\nb', 3, 3), 'insertText')

      expect(h.undo()).toEqual(snap('a\n', 2, 2))
      expect(h.undo()).toEqual(snap('a', 1, 1))
      expect(h.undo()).toEqual(snap('', 0, 0))
    })

    it('never coalesces commands (bold, indent, etc.)', () => {
      const h = new History(snap('hello', 5, 5))
      h.push(snap('hel', 3, 3), 'deleteContentBackward')
      vi.advanceTimersByTime(50)
      h.push(snap('**hel**', 5, 8), 'bold')
      vi.advanceTimersByTime(50)
      h.push(snap('**hel**!', 8, 8), 'insertText')

      expect(h.undo()).toEqual(snap('**hel**', 5, 8))
      expect(h.undo()).toEqual(snap('hel', 3, 3))
      expect(h.undo()).toEqual(snap('hello', 5, 5))
    })
  })

  describe('redo branch', () => {
    it('clears redo branch on new edit after undo', () => {
      const h = new History(snap('', 0, 0))
      vi.advanceTimersByTime(1000)
      h.push(snap('a', 1, 1), 'insertText')
      vi.advanceTimersByTime(1000)
      h.push(snap('ab', 2, 2), 'insertText')

      h.undo() // back to 'a'
      expect(h.canRedo()).toBe(true)

      vi.advanceTimersByTime(1000)
      h.push(snap('axy', 3, 3), 'insertText') // new edit clears redo

      expect(h.canRedo()).toBe(false)
      expect(h.undo()).toEqual(snap('a', 1, 1))
      expect(h.undo()).toEqual(snap('', 0, 0))
    })
  })

  describe('limits', () => {
    it('caps history depth at maxDepth', () => {
      const h = new History(snap('', 0, 0), { maxDepth: 3 })
      for (let i = 1; i <= 10; i++) {
        vi.advanceTimersByTime(1000)
        h.push(snap(`text${i}`, i, i), 'insertParagraph')
      }

      // Only 3 entries should remain (including the current state).
      let count = 0
      while (h.canUndo()) {
        h.undo()
        count++
      }
      expect(count).toBe(2) // maxDepth - 1 undoable steps
    })
  })

  describe('reset', () => {
    it('clears all history and starts fresh', () => {
      const h = new History(snap('', 0, 0))
      h.push(snap('a', 1, 1), 'insertText')
      h.push(snap('ab', 2, 2), 'insertText')

      h.reset(snap('new', 3, 3))

      expect(h.canUndo()).toBe(false)
      expect(h.canRedo()).toBe(false)
    })
  })

  describe('selection in snapshots', () => {
    it('preserves selection across undo/redo', () => {
      const h = new History(snap('hello', 0, 0))
      vi.advanceTimersByTime(1000)
      h.push(snap('hello world', 5, 11), 'insertText')

      const undone = h.undo()
      expect(undone).toEqual(snap('hello', 0, 0))

      const redone = h.redo()
      expect(redone).toEqual(snap('hello world', 5, 11))
    })
  })

  describe('beforeSelection (pre-edit cursor restoration)', () => {
    it('undo restores beforeSelection of the current entry', () => {
      const h = new History(snap('hello', 5, 5))
      vi.advanceTimersByTime(1000)
      // Before typing X, cursor was at position 2.
      h.push(
        {
          text: 'heXllo',
          selection: { anchor: 3, head: 3 },
          beforeSelection: { anchor: 2, head: 2 },
        },
        'insertText',
      )

      const undone = h.undo()
      // Cursor goes to 2 (pre-edit), not 5 (previous post-edit).
      expect(undone).toEqual({ text: 'hello', selection: { anchor: 2, head: 2 } })
    })

    it('coalescing preserves the first edit beforeSelection', () => {
      const h = new History(snap('hello', 5, 5))
      // First edit: cursor was at 5 before.
      h.push(
        {
          text: 'helloX',
          selection: { anchor: 6, head: 6 },
          beforeSelection: { anchor: 5, head: 5 },
        },
        'insertText',
      )
      vi.advanceTimersByTime(100)
      // Second coalesced edit: cursor was at 6 before, but we keep 5.
      h.push(
        {
          text: 'helloXY',
          selection: { anchor: 7, head: 7 },
          beforeSelection: { anchor: 6, head: 6 },
        },
        'insertText',
      )

      const undone = h.undo()
      // Cursor restored to 5 (first edit beforeSelection), not 6.
      expect(undone).toEqual({ text: 'hello', selection: { anchor: 5, head: 5 } })
    })

    it('redo returns the post-edit selection', () => {
      const h = new History(snap('hello', 5, 5))
      h.push(
        {
          text: 'heXllo',
          selection: { anchor: 3, head: 3 },
          beforeSelection: { anchor: 2, head: 2 },
        },
        'insertText',
      )

      h.undo()
      const redone = h.redo()
      expect(redone).toEqual({ text: 'heXllo', selection: { anchor: 3, head: 3 } })
    })

    it('falls back to previous selection when beforeSelection is absent', () => {
      const h = new History(snap('', 0, 0))
      // snap() helper doesn't set beforeSelection — simulates old snapshots.
      h.push(snap('hello', 5, 5), 'insertText')

      const undone = h.undo()
      expect(undone).toEqual(snap('', 0, 0))
    })
  })
})
