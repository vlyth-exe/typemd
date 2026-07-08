import { describe, expect, it } from 'vitest'
import { renderToDom } from './render'
import { tokenizeBlocks } from '../tokenize/block'

/** Render text and return the inner container + position map. */
function render(text: string): { inner: HTMLElement; map: ReturnType<typeof renderToDom> } {
  const inner = document.createElement('div')
  document.body.appendChild(inner)
  const blocks = tokenizeBlocks(text)
  const map = renderToDom(inner, text, blocks)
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

describe('renderToDom — structure', () => {
  it('wraps blocks in spans with data-block attributes', () => {
    const { inner } = render('# Heading')
    const span = inner.querySelector('span[data-block="heading"]')
    expect(span).toBeTruthy()
    expect(span!.textContent).toBe('# Heading')
  })

  it('renders paragraph content', () => {
    const { inner } = render('Just a paragraph.')
    const span = inner.querySelector('span[data-block="paragraph"]')
    expect(span!.textContent).toBe('Just a paragraph.')
  })

  it('renders code blocks with the correct type', () => {
    const { inner } = render('```\ncode\n```')
    const span = inner.querySelector('span[data-block="code-block"]')
    expect(span!.textContent).toBe('```\ncode\n```')
  })

  it('renders list items', () => {
    const { inner } = render('- item')
    const span = inner.querySelector('span[data-block="list-item"]')
    expect(span!.textContent).toBe('- item')
  })

  it('sets data-level for headings', () => {
    const { inner } = render('### Deep')
    const span = inner.querySelector('span[data-block="heading"]')
    expect(span!.getAttribute('data-level')).toBe('3')
  })
})

describe('renderToDom — full text coverage', () => {
  it('preserves every source character across blocks and gaps', () => {
    const text = '# Hi\n\nParagraph'
    const { inner } = render(text)
    const all = textNodes(inner)
    const total = all.join('')
    // Every character should be present somewhere.
    for (const ch of text) {
      expect(total).toContain(ch)
    }
  })

  it('renders inter-block gaps as bare text nodes', () => {
    const text = 'a\n\nb'
    const { inner } = render(text)
    const spans = inner.querySelectorAll('span[data-block]')
    expect(spans).toHaveLength(2)
    // Between the two spans there should be a bare text node with "\n\n"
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

describe('renderToDom — empty content', () => {
  it('inserts a <br> for empty text', () => {
    const { inner } = render('')
    expect(inner.querySelector('br')).toBeTruthy()
  })

  it('renders whitespace-only text as a gap text node (not <br>)', () => {
    const { inner } = render('\n\n')
    // Whitespace becomes a trailing gap text node, not a <br> fallback.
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
  it('maps positions within rendered blocks', () => {
    const text = '# Hello\n\nWorld'
    const { map } = render(text)
    // Position 2 is inside "# Hello"
    const dom = map.posToDom(2)
    expect(dom.node.nodeType).toBe(Node.TEXT_NODE)
    expect(dom.offset).toBe(2)
  })

  it('maps positions in inter-block gaps', () => {
    const text = 'a\n\nb'
    const { map } = render(text)
    // Position 1 is in the "\n\n" gap
    const dom = map.posToDom(1)
    expect(dom.node.nodeType).toBe(Node.TEXT_NODE)
  })
})
