import { describe, expect, it } from 'vitest'
import { decorate, isBlockLevel } from './decorator'
import { tokenize } from '../tokenize'
import type { Decoration } from '../model/types'

/** Tokenize text and return decorations. */
function dec(text: string): Decoration[] {
  return decorate(tokenize(text), text)
}

/** Tokenize text with a selection and return decorations. */
function decSel(text: string, anchor: number, head?: number): Decoration[] {
  return decorate(tokenize(text), text, { anchor, head: head ?? anchor })
}

/** Find decorations of a specific kind. */
function ofKind(decorations: Decoration[], kind: string): Decoration[] {
  return decorations.filter((d) => d.kind === kind)
}

describe('decorate — headings', () => {
  it('hides the # marker and applies block-heading to content', () => {
    const d = dec('# Hello')
    const hides = ofKind(d, 'hide')
    const headings = ofKind(d, 'block-heading')

    expect(hides).toHaveLength(1)
    expect(hides[0]!.start).toBe(0)
    expect(hides[0]!.end).toBe(2) // "# "

    expect(headings).toHaveLength(1)
    expect(headings[0]!.start).toBe(2)
    expect(headings[0]!.end).toBe(7)
  })

  it('handles level-3 heading', () => {
    const d = dec('### Deep')
    const hides = ofKind(d, 'hide')
    expect(hides[0]!.start).toBe(0)
    expect(hides[0]!.end).toBe(4) // "### "
  })

  it('handles heading with no space after #', () => {
    const d = dec('#')
    const hides = ofKind(d, 'hide')
    expect(hides[0]!.end).toBe(1) // just "#", no space
  })

  it('sets revealOnFocus on all decorations', () => {
    const d = dec('# Hi')
    for (const deco of d) {
      expect(deco.revealOnFocus).toBe(true)
    }
  })
})

describe('decorate — strong', () => {
  it('hides ** markers and applies bold to content', () => {
    const d = dec('**bold**')
    const hides = ofKind(d, 'hide')
    const bolds = ofKind(d, 'bold')

    expect(hides).toHaveLength(2)
    expect(hides[0]!.start).toBe(0)
    expect(hides[0]!.end).toBe(2)
    expect(hides[1]!.start).toBe(6)
    expect(hides[1]!.end).toBe(8)

    expect(bolds).toHaveLength(1)
    expect(bolds[0]!.start).toBe(2)
    expect(bolds[0]!.end).toBe(6)
  })

  it('handles __ markers', () => {
    const d = dec('__bold__')
    const bolds = ofKind(d, 'bold')
    expect(bolds[0]!.start).toBe(2)
    expect(bolds[0]!.end).toBe(6)
  })
})

describe('decorate — em', () => {
  it('hides * markers and applies italic to content', () => {
    const d = dec('*italic*')
    const hides = ofKind(d, 'hide')
    const italics = ofKind(d, 'italic')

    expect(hides).toHaveLength(2)
    expect(italics[0]!.start).toBe(1)
    expect(italics[0]!.end).toBe(7)
  })

  it('handles _ markers', () => {
    const d = dec('_italic_')
    const italics = ofKind(d, 'italic')
    expect(italics[0]!.start).toBe(1)
    expect(italics[0]!.end).toBe(7)
  })
})

describe('decorate — code-inline', () => {
  it('hides backtick markers and applies mono to content', () => {
    const d = dec('`code`')
    const hides = ofKind(d, 'hide')
    const monos = ofKind(d, 'mono')

    expect(hides).toHaveLength(2)
    expect(hides[0]!.start).toBe(0)
    expect(hides[0]!.end).toBe(1)
    expect(hides[1]!.start).toBe(5)
    expect(hides[1]!.end).toBe(6)

    expect(monos[0]!.start).toBe(1)
    expect(monos[0]!.end).toBe(5)
  })
})

describe('decorate — links', () => {
  it('hides brackets/URL and applies link with href in meta', () => {
    const d = dec('[text](http://url.com)')
    const hides = ofKind(d, 'hide')
    const links = ofKind(d, 'link')

    expect(hides).toHaveLength(2)
    expect(hides[0]!.start).toBe(0) // [
    expect(hides[0]!.end).toBe(1)
    expect(hides[1]!.start).toBe(5) // ](url)
    expect(hides[1]!.end).toBe(22)

    expect(links).toHaveLength(1)
    expect(links[0]!.start).toBe(1)
    expect(links[0]!.end).toBe(5)
    expect(links[0]!.meta).toBe('http://url.com')
  })

  it('hides ![ for images and sets meta to URL', () => {
    const d = dec('![alt](img.png)')
    const hides = ofKind(d, 'hide')
    const links = ofKind(d, 'link')

    expect(hides[0]!.start).toBe(0)
    expect(hides[0]!.end).toBe(2) // ![
    expect(links[0]!.start).toBe(2)
    expect(links[0]!.end).toBe(5)
    expect(links[0]!.meta).toBe('img.png')
  })
})

describe('decorate — code blocks', () => {
  it('hides fences and applies code-block to content', () => {
    const text = '```\ncode\n```'
    const d = dec(text)
    const hides = ofKind(d, 'hide')
    const codeBlocks = ofKind(d, 'code-block')

    expect(hides).toHaveLength(2)
    expect(hides[0]!.start).toBe(0)
    expect(hides[0]!.end).toBe(4) // opening ``` + \n
    expect(hides[1]!.start).toBe(8) // \n + closing ```
    expect(hides[1]!.end).toBe(12)

    expect(codeBlocks).toHaveLength(1)
  })

  it('handles info string in opening fence', () => {
    const text = '```js\ncode\n```'
    const d = dec(text)
    const hides = ofKind(d, 'hide')
    expect(hides[0]!.end).toBe(6) // ```js\n
  })

  it('handles code block without closing fence', () => {
    const text = '```\ncode'
    const d = dec(text)
    const codeBlocks = ofKind(d, 'code-block')
    expect(codeBlocks).toHaveLength(1)
    expect(codeBlocks[0]!.start).toBe(0)
  })
})

describe('decorate — blockquotes', () => {
  it('hides > marker and applies quote to content', () => {
    const d = dec('> quote')
    const hides = ofKind(d, 'hide')
    const quotes = ofKind(d, 'quote')

    expect(hides).toHaveLength(1)
    expect(hides[0]!.start).toBe(0)
    expect(hides[0]!.end).toBe(2) // "> "

    expect(quotes).toHaveLength(1)
    expect(quotes[0]!.start).toBe(2)
    expect(quotes[0]!.end).toBe(7)
  })

  it('handles >> nested blockquote', () => {
    const d = dec('>> nested')
    const hides = ofKind(d, 'hide')
    expect(hides[0]!.end).toBe(3) // ">> "
  })
})

describe('decorate — list items', () => {
  it('hides bullet marker', () => {
    const d = dec('- item')
    const hides = ofKind(d, 'hide')
    expect(hides).toHaveLength(1)
    expect(hides[0]!.start).toBe(0)
    expect(hides[0]!.end).toBe(2) // "- "
  })

  it('hides ordered list marker', () => {
    const d = dec('1. first')
    const hides = ofKind(d, 'hide')
    expect(hides[0]!.start).toBe(0)
    expect(hides[0]!.end).toBe(3) // "1. "
  })
})

describe('decorate — hr', () => {
  it('produces no decorations for HR (CSS-styled)', () => {
    const d = dec('---')
    expect(d).toHaveLength(0)
  })
})

describe('decorate — offset integrity', () => {
  it('every decoration range is valid within text', () => {
    const samples = [
      '# Hello **world**',
      '`code` and *italic*',
      '[link](url)',
      '```\ncode\n```',
      '> quote\n\n- item',
      '![img](pic.png)',
    ]
    for (const text of samples) {
      const decorations = dec(text)
      for (const d of decorations) {
        expect(d.start).toBeGreaterThanOrEqual(0)
        expect(d.end).toBeLessThanOrEqual(text.length)
        expect(d.start).toBeLessThanOrEqual(d.end)
      }
    }
  })
})

describe('isBlockLevel', () => {
  it('returns true for block-level kinds', () => {
    expect(isBlockLevel('block-heading')).toBe(true)
    expect(isBlockLevel('code-block')).toBe(true)
    expect(isBlockLevel('quote')).toBe(true)
  })

  it('returns false for inline kinds', () => {
    expect(isBlockLevel('hide')).toBe(false)
    expect(isBlockLevel('bold')).toBe(false)
    expect(isBlockLevel('italic')).toBe(false)
    expect(isBlockLevel('mono')).toBe(false)
    expect(isBlockLevel('link')).toBe(false)
    expect(isBlockLevel('dim')).toBe(false)
  })
})

describe('decorate — reveal-on-focus (dim vs hide)', () => {
  it('dims heading marker when cursor is on the heading line', () => {
    const d = decSel('# Hello', 3) // cursor inside "Hello"
    const dims = ofKind(d, 'dim')
    const hides = ofKind(d, 'hide')
    expect(dims).toHaveLength(1)
    expect(dims[0]!.start).toBe(0)
    expect(dims[0]!.end).toBe(2)
    expect(hides).toHaveLength(0)
  })

  it('hides heading marker when cursor is on a different line', () => {
    const d = decSel('# Hello\n\nWorld', 9) // cursor on "World" line
    const dims = ofKind(d, 'dim')
    const hides = ofKind(d, 'hide')
    expect(dims).toHaveLength(0)
    expect(hides).toHaveLength(1)
  })

  it('dims strong markers when cursor is on the same line', () => {
    const d = decSel('**bold**', 4) // cursor inside "bold"
    const dims = ofKind(d, 'dim')
    const hides = ofKind(d, 'hide')
    expect(dims).toHaveLength(2) // opening ** and closing **
    expect(hides).toHaveLength(0)
  })

  it('dims link brackets when cursor is on the same line', () => {
    const d = decSel('[text](url)', 2) // cursor inside "text"
    const dims = ofKind(d, 'dim')
    const hides = ofKind(d, 'hide')
    expect(dims).toHaveLength(2) // [ and ](url)
    expect(hides).toHaveLength(0)
  })

  it('dims code block fences when cursor is inside the block', () => {
    const d = decSel('```\ncode\n```', 5) // cursor on "code" line
    const dims = ofKind(d, 'dim')
    expect(dims).toHaveLength(2) // opening and closing fences
  })

  it('dims blockquote marker when cursor is on the quote line', () => {
    const d = decSel('> quote', 4)
    const dims = ofKind(d, 'dim')
    expect(dims).toHaveLength(1)
  })

  it('dims list item marker when cursor is on the list line', () => {
    const d = decSel('- item', 3)
    const dims = ofKind(d, 'dim')
    expect(dims).toHaveLength(1)
  })

  it('dims markers on all lines covered by a multi-line selection', () => {
    const text = '# Heading\n\n**bold**'
    const d = decSel(text, 2, 13) // selection spanning both lines
    const dims = ofKind(d, 'dim')
    expect(dims.length).toBeGreaterThanOrEqual(3) // # and both **
  })

  it('produces no dim when selection is undefined', () => {
    const d = dec('# Hello')
    expect(ofKind(d, 'dim')).toHaveLength(0)
    expect(ofKind(d, 'hide')).toHaveLength(1)
  })
})
