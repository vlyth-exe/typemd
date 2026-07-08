import { describe, expect, it } from 'vitest'
import {
  beginComposition,
  commitComposition,
  compositionDisplay,
  createCompositionState,
  updateComposition,
} from './composition'

describe('composition state machine', () => {
  it('starts inactive', () => {
    const s = createCompositionState()
    expect(s.active).toBe(false)
    expect(s.buffer).toBe('')
  })

  it('begins anchored at the current selection', () => {
    const s = beginComposition(createCompositionState(), { anchor: 3, head: 5 })
    expect(s.active).toBe(true)
    expect(s.start).toBe(3)
    expect(s.end).toBe(5)
  })

  it('normalizes a reversed selection on begin', () => {
    const s = beginComposition(createCompositionState(), { anchor: 5, head: 3 })
    expect(s.start).toBe(3)
    expect(s.end).toBe(5)
  })

  it('buffers updates without touching source text', () => {
    let s = beginComposition(createCompositionState(), { anchor: 0, head: 0 })
    s = updateComposition(s, 'こん')
    expect(s.buffer).toBe('こん')
    expect(s.active).toBe(true)
  })

  it('ignores updates when inactive', () => {
    const s = updateComposition(createCompositionState(), 'x')
    expect(s.active).toBe(false)
  })

  it('commits the final buffer on end', () => {
    let s = beginComposition(createCompositionState(), { anchor: 0, head: 0 })
    s = updateComposition(s, 'こんにちは')
    const committed = commitComposition(s)
    expect(committed).toEqual({ start: 0, end: 0, buffer: 'こんにちは' })
  })

  it('renders the buffer inline during composition', () => {
    let s = beginComposition(createCompositionState(), { anchor: 5, head: 5 })
    s = updateComposition(s, 'XY')
    expect(compositionDisplay('hello world', s)).toBe('helloXY world')
  })

  it('renders over a replaced selection range', () => {
    let s = beginComposition(createCompositionState(), { anchor: 0, head: 5 })
    s = updateComposition(s, 'bye')
    expect(compositionDisplay('hello world', s)).toBe('bye world')
  })

  it('returns the plain text when not composing', () => {
    expect(compositionDisplay('hello', createCompositionState())).toBe('hello')
  })

  it('returns null when committing while inactive', () => {
    expect(commitComposition(createCompositionState())).toBeNull()
  })
})
