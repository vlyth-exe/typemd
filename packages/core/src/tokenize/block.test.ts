import { describe, expect, it } from 'vitest'
import { tokenizeBlocks } from './block'
import { tokenize } from './index'

const types = (tokens: { type: string }[]) => tokens.map((t) => t.type)

/** Assert every token's [start, end) slices correctly from the text. */
function expectOffsetIntegrity(text: string): void {
  for (const token of tokenizeBlocks(text)) {
    expect(text.slice(token.start, token.end)).toBeDefined()
    // A token's range must be valid and non-negative.
    expect(token.start).toBeLessThanOrEqual(token.end)
    expect(token.start).toBeGreaterThanOrEqual(0)
    expect(token.end).toBeLessThanOrEqual(text.length)
  }
}

describe('tokenizeBlocks — offset integrity', () => {
  it('every token slices back to valid text', () => {
    const samples = [
      '',
      '\n',
      '# Hi',
      'para1\n\npara2',
      '```\ncode\n```',
      '- a\n- b',
      '> quote',
      '---',
      '1. first\n2. second',
      '## Heading 2\n\ntext',
    ]
    for (const text of samples) expectOffsetIntegrity(text)
  })
})

describe('tokenizeBlocks — headings', () => {
  it('produces a heading token with the correct level', () => {
    const text = '# Hello'
    const tokens = tokenizeBlocks(text)
    expect(tokens).toHaveLength(1)
    expect(tokens[0]!.type).toBe('heading')
    expect(tokens[0]!.level).toBe(1)
    expect(text.slice(tokens[0]!.start, tokens[0]!.end)).toBe('# Hello')
  })

  it('handles all heading levels 1-6', () => {
    for (let lvl = 1; lvl <= 6; lvl++) {
      const text = `${'#'.repeat(lvl)} Heading`
      const token = tokenizeBlocks(text)[0]!
      expect(token.type).toBe('heading')
      expect(token.level).toBe(lvl)
    }
  })

  it('does not treat 7+ hashes as a heading', () => {
    const tokens = tokenizeBlocks('####### Not a heading')
    expect(tokens[0]!.type).not.toBe('heading')
  })

  it('does not treat hash-without-space as a heading', () => {
    const tokens = tokenizeBlocks('#noSpace')
    expect(tokens[0]!.type).not.toBe('heading')
  })
})

describe('tokenizeBlocks — paragraphs', () => {
  it('groups consecutive lines into one paragraph', () => {
    const text = 'line one\nline two\nline three'
    const tokens = tokenizeBlocks(text)
    expect(tokens).toHaveLength(1)
    expect(tokens[0]!.type).toBe('paragraph')
    expect(text.slice(tokens[0]!.start, tokens[0]!.end)).toBe(
      'line one\nline two\nline three',
    )
  })

  it('separates paragraphs at blank lines', () => {
    const text = 'first\n\nsecond'
    const tokens = tokenizeBlocks(text)
    expect(tokens).toHaveLength(2)
    expect(tokens[0]!.type).toBe('paragraph')
    expect(tokens[1]!.type).toBe('paragraph')
    expect(text.slice(tokens[0]!.start, tokens[0]!.end)).toBe('first')
    expect(text.slice(tokens[1]!.start, tokens[1]!.end)).toBe('second')
  })
})

describe('tokenizeBlocks — code fences', () => {
  it('captures a fenced code block including fences', () => {
    const text = '```\ncode\n```'
    const tokens = tokenizeBlocks(text)
    expect(tokens).toHaveLength(1)
    expect(tokens[0]!.type).toBe('code-block')
    expect(text.slice(tokens[0]!.start, tokens[0]!.end)).toBe('```\ncode\n```')
  })

  it('captures the language info string in the marker area', () => {
    const text = '```js\nconsole.log(1)\n```'
    const token = tokenizeBlocks(text)[0]!
    expect(token.type).toBe('code-block')
    expect(text.slice(token.start, token.end)).toBe(
      '```js\nconsole.log(1)\n```',
    )
  })

  it('extends an unclosed fence to EOF', () => {
    const text = '```\nunclosed code'
    const token = tokenizeBlocks(text)[0]!
    expect(token.type).toBe('code-block')
    expect(text.slice(token.start, token.end)).toBe('```\nunclosed code')
  })

  it('separates a code block from surrounding paragraphs', () => {
    const text = 'before\n\n```\ncode\n```\n\nafter'
    const tokens = tokenizeBlocks(text)
    expect(types(tokens)).toEqual([
      'paragraph',
      'code-block',
      'paragraph',
    ])
  })
})

describe('tokenizeBlocks — blockquotes', () => {
  it('recognises a blockquote line', () => {
    const text = '> quoted text'
    const token = tokenizeBlocks(text)[0]!
    expect(token.type).toBe('blockquote')
    expect(text.slice(token.start, token.end)).toBe('> quoted text')
  })
})

describe('tokenizeBlocks — horizontal rules', () => {
  it('recognises ---', () => {
    expect(tokenizeBlocks('---')[0]!.type).toBe('hr')
  })
  it('recognises ***', () => {
    expect(tokenizeBlocks('***')[0]!.type).toBe('hr')
  })
  it('recognises ___', () => {
    expect(tokenizeBlocks('___')[0]!.type).toBe('hr')
  })
  it('does not treat -- (two dashes) as an hr', () => {
    expect(tokenizeBlocks('--')[0]!.type).not.toBe('hr')
  })
})

describe('tokenizeBlocks — lists', () => {
  it('recognises bullet list items', () => {
    const text = '- item one\n- item two'
    const tokens = tokenizeBlocks(text)
    expect(types(tokens)).toEqual(['list-item', 'list-item'])
    expect(text.slice(tokens[0]!.start, tokens[0]!.end)).toBe('- item one')
  })

  it('recognises ordered list items', () => {
    const text = '1. first\n2. second'
    const tokens = tokenizeBlocks(text)
    expect(types(tokens)).toEqual(['list-item', 'list-item'])
    expect(text.slice(tokens[1]!.start, tokens[1]!.end)).toBe('2. second')
  })

  it('recognises + as a bullet marker', () => {
    expect(tokenizeBlocks('+ item')[0]!.type).toBe('list-item')
  })
})

describe('tokenizeBlocks — error tolerance', () => {
  it('never throws on empty text', () => {
    expect(() => tokenizeBlocks('')).not.toThrow()
    expect(tokenizeBlocks('')).toEqual([])
  })

  it('treats unrecognised content as paragraph', () => {
    expect(tokenizeBlocks('just text')[0]!.type).toBe('paragraph')
  })
})

describe('tokenize — inline children', () => {
  it('populates inline children for paragraphs', () => {
    const text = 'Hello **world**'
    const tokens = tokenize(text)
    expect(tokens[0]!.children).toBeDefined()
    expect(tokens[0]!.children!.length).toBeGreaterThan(0)
    const strong = tokens[0]!.children!.find((c) => c.type === 'strong')
    expect(strong).toBeDefined()
    expect(text.slice(strong!.start, strong!.end)).toBe('**world**')
  })

  it('populates inline children for headings', () => {
    const text = '# `code` heading'
    const tokens = tokenize(text)
    const code = tokens[0]!.children!.find((c) => c.type === 'code-inline')
    expect(code).toBeDefined()
    expect(text.slice(code!.start, code!.end)).toBe('`code`')
  })

  it('does not add children to code blocks', () => {
    const text = '```\n**not bold**\n```'
    const tokens = tokenize(text)
    expect(tokens[0]!.children).toBeUndefined()
  })
})
