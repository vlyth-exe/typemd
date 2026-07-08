import { describe, expect, it } from 'vitest'
import { tokenizeInline } from './inline'

const types = (tokens: { type: string }[]) => tokens.map((t) => t.type)

/** Verify that inline token offsets reconstruct the exact source text. */
function expectFullCoverage(text: string, start: number, end: number): void {
  const tokens = tokenizeInline(text, start, end)
  // Walk through tokens; there should be no gaps or overlaps.
  let pos = start
  for (const t of tokens) {
    expect(t.start).toBe(pos)
    pos = t.end
  }
  expect(pos).toBe(end)
}

describe('tokenizeInline — full coverage', () => {
  it('covers the entire region with no gaps', () => {
    expectFullCoverage('hello world', 0, 11)
    expectFullCoverage('**bold** and `code`', 0, 19)
    expectFullCoverage('[link](url) text', 0, 16)
  })
})

describe('tokenizeInline — strong', () => {
  it('matches **bold**', () => {
    const tokens = tokenizeInline('**bold**', 0, 8)
    const strong = tokens.find((t) => t.type === 'strong')!
    expect(strong).toBeDefined()
    expect(strong.start).toBe(0)
    expect(strong.end).toBe(8)
  })

  it('matches __bold__', () => {
    const tokens = tokenizeInline('__bold__', 0, 8)
    expect(types(tokens)).toContain('strong')
  })

  it('leaves unmatched ** as text', () => {
    const tokens = tokenizeInline('no closing **', 0, 13)
    expect(tokens.every((t) => t.type === 'text')).toBe(true)
  })
})

describe('tokenizeInline — emphasis', () => {
  it('matches *italic*', () => {
    const tokens = tokenizeInline('*italic*', 0, 8)
    const em = tokens.find((t) => t.type === 'em')!
    expect(em).toBeDefined()
    expect(em.start).toBe(0)
    expect(em.end).toBe(8)
  })

  it('distinguishes ** from *', () => {
    const text = '**bold** not *em*'
    const tokens = tokenizeInline(text, 0, text.length)
    const strong = tokens.filter((t) => t.type === 'strong')
    const em = tokens.filter((t) => t.type === 'em')
    expect(strong).toHaveLength(1)
    expect(em).toHaveLength(1)
  })
})

describe('tokenizeInline — code', () => {
  it('matches `code`', () => {
    const tokens = tokenizeInline('`code`', 0, 6)
    const code = tokens.find((t) => t.type === 'code-inline')!
    expect(code.start).toBe(0)
    expect(code.end).toBe(6)
  })

  it('does not match a single backtick without a close', () => {
    const tokens = tokenizeInline('just ` text', 0, 11)
    expect(tokens.every((t) => t.type === 'text')).toBe(true)
  })
})

describe('tokenizeInline — links and images', () => {
  it('matches [text](url)', () => {
    const text = '[click](http://x)'
    const tokens = tokenizeInline(text, 0, text.length)
    const link = tokens.find((t) => t.type === 'link')!
    expect(link.start).toBe(0)
    expect(link.end).toBe(text.length)
  })

  it('matches ![alt](url)', () => {
    const text = '![img](http://x)'
    const tokens = tokenizeInline(text, 0, text.length)
    const img = tokens.find((t) => t.type === 'image')!
    expect(img.start).toBe(0)
    expect(img.end).toBe(text.length)
  })

  it('distinguishes image from link', () => {
    const text = '![img](u) and [link](u)'
    const tokens = tokenizeInline(text, 0, text.length)
    expect(tokens.filter((t) => t.type === 'image')).toHaveLength(1)
    expect(tokens.filter((t) => t.type === 'link')).toHaveLength(1)
  })
})

describe('tokenizeInline — mixed content', () => {
  it('tokenises a mix of text and marks', () => {
    const text = 'Hello **world** and `code`'
    const tokens = tokenizeInline(text, 0, text.length)
    // Should have text, strong, text, code-inline in sequence
    expect(tokens[0]!.type).toBe('text')
    expect(tokens[1]!.type).toBe('strong')
    expect(tokens[2]!.type).toBe('text')
    expect(tokens[3]!.type).toBe('code-inline')
  })

  it('handles multiple marks in sequence', () => {
    const text = '*a* *b* *c*'
    const tokens = tokenizeInline(text, 0, text.length)
    const ems = tokens.filter((t) => t.type === 'em')
    expect(ems).toHaveLength(3)
  })
})

describe('tokenizeInline — error tolerance', () => {
  it('handles empty region', () => {
    expect(tokenizeInline('hello', 0, 0)).toEqual([])
  })

  it('handles plain text with no marks', () => {
    const tokens = tokenizeInline('just plain text', 0, 15)
    expect(tokens).toHaveLength(1)
    expect(tokens[0]!.type).toBe('text')
  })
})
