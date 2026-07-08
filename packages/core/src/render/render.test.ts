import { describe, expect, it } from 'vitest'
import { renderToDom } from './render'
import { tokenize } from '../tokenize'
import { decorate } from '../decorate/decorator'

/** Render text and return the inner container + position map. */
function render(text: string): { inner: HTMLElement; map: ReturnType<typeof renderToDom> } {
  const inner = document.createElement('div')
  document.body.appendChild(inner)
  const blocks = tokenize(text)
  const decorations = decorate(blocks, text)
  const map = renderToDom(inner, text, blocks, decorations)
  return { inner, map }
}

/** Collect all text node contents from the inner container. */
function textNodes(el: HTMLElement): string[] {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const result: string[] = []
  let node: Node | null
  while ((node = walker.nextNode())) {
    result.push(node.textContent ?? '')
  }
  return result
}

/** Get all hidden spans. */
function hiddenSpans(el: HTMLElement): HTMLElement[] {
  return Array.from(el.querySelectorAll('.typemd-hidden'))
}

describe('renderToDom — rich rendering', () => {
  it('renders headings with hidden marker and data-level', () => {
    const { inner } = render('# Hello')
    const span = inner.querySelector('span[data-block="heading"]')
    expect(span).toBeTruthy()
    expect(span!.getAttribute('data-level')).toBe('1')
    const hidden = hiddenSpans(inner)
    expect(hidden).toHaveLength(1)
    expect(hidden[0]!.textContent).toBe('# ')
    // Heading content is visible
    expect(span!.textContent).toContain('Hello')
  })

  it('renders bold text with <strong> and hidden ** markers', () => {
    const { inner } = render('**bold**')
    const strong = inner.querySelector('strong')
    expect(strong).toBeTruthy()
    expect(strong!.textContent).toBe('bold')
    const hidden = hiddenSpans(inner)
    expect(hidden).toHaveLength(2)
    expect(hidden[0]!.textContent).toBe('**')
    expect(hidden[1]!.textContent).toBe('**')
  })

  it('renders italic text with <em> and hidden * markers', () => {
    const { inner } = render('*italic*')
    const em = inner.querySelector('em')
    expect(em).toBeTruthy()
    expect(em!.textContent).toBe('italic')
    expect(hiddenSpans(inner)).toHaveLength(2)
  })

  it('renders inline code with <code> and hidden backticks', () => {
    const { inner } = render('`code`')
    const code = inner.querySelector('code')
    expect(code).toBeTruthy()
    expect(code!.textContent).toBe('code')
    expect(hiddenSpans(inner)).toHaveLength(2)
  })

  it('renders links with <a href> and hidden brackets', () => {
    const { inner } = render('[text](http://url.com)')
    const a = inner.querySelector('a')
    expect(a).toBeTruthy()
    expect(a!.getAttribute('href')).toBe('http://url.com')
    expect(a!.textContent).toBe('text')
    expect(hiddenSpans(inner)).toHaveLength(2)
  })

  it('renders code blocks with hidden fences', () => {
    const { inner } = render('```\ncode\n```')
    const block = inner.querySelector('span[data-block="code-block"]')
    expect(block).toBeTruthy()
    expect(block!.textContent).toContain('code')
    const hidden = hiddenSpans(inner)
    expect(hidden).toHaveLength(2)
    expect(hidden[0]!.textContent).toBe('```\n') // opening fence + newline
    expect(hidden[1]!.textContent).toBe('\n```') // newline + closing fence
  })

  it('renders blockquotes with hidden > marker', () => {
    const { inner } = render('> quote')
    const block = inner.querySelector('span[data-block="blockquote"]')
    expect(block).toBeTruthy()
    const hidden = hiddenSpans(inner)
    expect(hidden).toHaveLength(1)
    expect(hidden[0]!.textContent).toBe('> ')
  })

  it('renders list items with hidden marker', () => {
    const { inner } = render('- item')
    const block = inner.querySelector('span[data-block="list-item"]')
    expect(block).toBeTruthy()
    const hidden = hiddenSpans(inner)
    expect(hidden).toHaveLength(1)
    expect(hidden[0]!.textContent).toBe('- ')
  })

  it('renders mixed inline marks correctly', () => {
    const { inner } = render('# **bold** and *italic*')
    expect(inner.querySelector('span[data-block="heading"]')).toBeTruthy()
    expect(inner.querySelector('strong')).toBeTruthy()
    expect(inner.querySelector('em')).toBeTruthy()
  })
})

describe('renderToDom — full text coverage', () => {
  it('preserves every source character across visible and hidden nodes', () => {
    const text = '# Hi\n\n**bold**'
    const { inner } = render(text)
    const all = textNodes(inner).join('')
    for (const ch of text) {
      expect(all).toContain(ch)
    }
  })

  it('renders inter-block gaps as bare text nodes', () => {
    const text = 'a\n\nb'
    const { inner } = render(text)
    const texts = textNodes(inner)
    expect(texts).toContain('\n\n')
  })

  it('preserves trailing newlines', () => {
    const text = 'hello\n'
    const { inner } = render(text)
    const total = textNodes(inner).join('')
    expect(total).toBe('hello\n')
  })
})

describe('renderToDom — hidden spans', () => {
  it('hidden spans have typemd-hidden class and aria-hidden', () => {
    const { inner } = render('# Hello')
    const hidden = hiddenSpans(inner)
    expect(hidden[0]!.className).toBe('typemd-hidden')
    expect(hidden[0]!.getAttribute('aria-hidden')).toBe('true')
  })
})

/** Render text with a selection (reveal-on-focus) and return inner + map. */
function renderFocused(
  text: string,
  anchor: number,
  head?: number,
): { inner: HTMLElement; map: ReturnType<typeof renderToDom> } {
  const inner = document.createElement('div')
  document.body.appendChild(inner)
  const blocks = tokenize(text)
  const decorations = decorate(blocks, text, { anchor, head: head ?? anchor })
  const map = renderToDom(inner, text, blocks, decorations)
  return { inner, map }
}

describe('renderToDom — dim (reveal-on-focus)', () => {
  it('renders dim markers as visible spans (not display:none)', () => {
    const { inner } = renderFocused('# Hello', 3)

    const dim = inner.querySelector('.typemd-dim')
    expect(dim).toBeTruthy()
    expect(dim!.textContent).toBe('# ')
    // No hidden spans when the line is focused.
    expect(inner.querySelectorAll('.typemd-hidden')).toHaveLength(0)
  })

  it('renders dim markers as selectable text nodes', () => {
    const { map } = renderFocused('**bold**', 4)

    // Position 0 should map to the dim span's text node (selectable).
    const dom = map.posToDom(0)
    expect(dom.node.nodeType).toBe(Node.TEXT_NODE)
    expect(dom.node.textContent).toBe('**')
  })

  it('renders both dim and styled content for focused strong', () => {
    const { inner } = renderFocused('**bold**', 4)

    const dims = inner.querySelectorAll('.typemd-dim')
    expect(dims).toHaveLength(2) // opening ** and closing **
    expect(dims[0]!.textContent).toBe('**')
    expect(dims[1]!.textContent).toBe('**')

    const strong = inner.querySelector('strong')
    expect(strong).toBeTruthy()
    expect(strong!.textContent).toBe('bold')
  })
})

describe('renderToDom — sentinels', () => {
  it('inserts sentinel at block start when block begins with hidden range', () => {
    const { map } = render('# Hello')
    // The sentinel is a zero-width text node at position 0.
    const dom = map.posToDom(0)
    expect(dom.node.nodeType).toBe(Node.TEXT_NODE)
    expect(dom.node.textContent).toBe('')
    expect(dom.offset).toBe(0)
  })

  it('inserts sentinel at block end when block ends with hidden range', () => {
    const { map } = render('**bold**')
    // Position 8 (after closing **) should map to a sentinel.
    const dom = map.posToDom(8)
    expect(dom.node.nodeType).toBe(Node.TEXT_NODE)
  })
})

describe('renderToDom — empty content', () => {
  it('inserts a <br> for empty text', () => {
    const { inner } = render('')
    expect(inner.querySelector('br')).toBeTruthy()
  })

  it('renders whitespace-only text as a gap text node (not <br>)', () => {
    const { inner } = render('\n\n')
    expect(inner.querySelector('br')).toBeNull()
    expect(inner.textContent).toBe('\n\n')
  })
})

describe('renderToDom — determinism', () => {
  it('produces byte-identical DOM for the same input', () => {
    const text = '# Heading\n\nParagraph **bold**\n\n- item'
    const r1 = render(text)
    const r2 = render(text)
    expect(r1.inner.innerHTML).toBe(r2.inner.innerHTML)
  })

  it('produces identical position maps for the same input', () => {
    const text = '# Heading\n\nParagraph'
    const r1 = render(text)
    const r2 = render(text)
    expect(r1.map.extent).toBe(r2.map.extent)
  })
})

describe('renderToDom — position map integration', () => {
  it('maps positions within rendered blocks (skipping hidden ranges)', () => {
    const { map } = render('# Hello')
    // Position 3 is inside "Hello" (after hidden "# ")
    const dom = map.posToDom(3)
    expect(dom.node.nodeType).toBe(Node.TEXT_NODE)
    expect((dom.node.textContent ?? '').startsWith('Hello')).toBe(true)
  })

  it('maps positions in inter-block gaps', () => {
    const text = 'a\n\nb'
    const { map } = render(text)
    const dom = map.posToDom(1)
    expect(dom.node.nodeType).toBe(Node.TEXT_NODE)
  })

  it('position inside hidden range snaps to nearest selectable', () => {
    const { map } = render('# Hello')
    // Position 1 is inside the hidden "# " — should snap to a sentinel
    const dom = map.posToDom(1)
    expect(dom.node.nodeType).toBe(Node.TEXT_NODE)
    // Should map back to position 0 (the sentinel) not 1
    const back = map.domToPos(dom.node, dom.offset)
    expect(back).toBe(0)
  })
})
