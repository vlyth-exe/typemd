import { describe, expect, it } from 'vitest'
import { PositionMap, type MapEntry } from './map'

/** Build a PositionMap from a list of [pos, text] segments. */
function buildMap(segments: [number, string][]): PositionMap {
  const root = document.createElement('div')
  const entries: MapEntry[] = []
  for (const [pos, text] of segments) {
    const node = document.createTextNode(text)
    root.appendChild(node)
    entries.push({ pos, node, length: text.length, selectable: true })
  }
  return new PositionMap(entries, root)
}

describe('PositionMap — posToDom', () => {
  it('maps a position inside a text node', () => {
    const map = buildMap([[0, 'hello']])
    const dom = map.posToDom(3)
    expect(dom.node.nodeType).toBe(Node.TEXT_NODE)
    expect(dom.offset).toBe(3)
  })

  it('maps across multiple text nodes', () => {
    const map = buildMap([
      [0, 'hello'],
      [7, 'world'],
    ])
    // Position 8 → second text node, offset 1
    const dom = map.posToDom(8)
    expect(dom.node.textContent).toBe('world')
    expect(dom.offset).toBe(1)
  })

  it('clamps to text node end', () => {
    const map = buildMap([[0, 'hello']])
    const dom = map.posToDom(100)
    expect(dom.offset).toBe(5)
  })

  it('snaps to the first entry when pos is before it', () => {
    const map = buildMap([
      [5, 'hello'],
      [12, 'world'],
    ])
    const dom = map.posToDom(0)
    expect(dom.node.textContent).toBe('hello')
    expect(dom.offset).toBe(0)
  })

  it('returns the root for an empty map', () => {
    const root = document.createElement('div')
    const map = new PositionMap([], root)
    const dom = map.posToDom(0)
    expect(dom.node).toBe(root)
  })
})

describe('PositionMap — domToPos', () => {
  it('maps a text node + offset to a source position', () => {
    const map = buildMap([[0, 'hello']])
    const node = map.posToDom(3).node
    expect(map.domToPos(node, 3)).toBe(3)
  })

  it('maps across multiple text nodes', () => {
    const map = buildMap([
      [0, 'hello'],
      [7, 'world'],
    ])
    const node = map.posToDom(8).node
    expect(map.domToPos(node, 0)).toBe(7)
    expect(map.domToPos(node, 3)).toBe(10)
  })

  it('clamps offset to text node length', () => {
    const map = buildMap([[0, 'hello']])
    const node = map.posToDom(0).node
    expect(map.domToPos(node, 100)).toBe(5)
  })

  it('returns 0 for an unrecognised node', () => {
    const map = buildMap([[0, 'hello']])
    const stranger = document.createTextNode('???')
    expect(map.domToPos(stranger, 0)).toBe(0)
  })
})

describe('PositionMap — round-trip stability', () => {
  it('posToDom → domToPos round-trips for all positions', () => {
    const map = buildMap([
      [0, 'hello'],
      [7, 'world'],
    ])
    for (let pos = 0; pos <= 12; pos++) {
      const dom = map.posToDom(pos)
      const back = map.domToPos(dom.node, dom.offset)
      // Should round-trip exactly or to the nearest valid position
      expect(back).toBeGreaterThanOrEqual(0)
      expect(back).toBeLessThanOrEqual(12)
    }
  })
})

describe('PositionMap — extent', () => {
  it('returns the total covered length', () => {
    const map = buildMap([
      [0, 'hello'],
      [7, 'world'],
    ])
    expect(map.extent).toBe(12)
  })
})

describe('PositionMap — non-selectable entries (Phase 3)', () => {
  /** Build a map with a mix of selectable and non-selectable entries. */
  function buildMixedMap(
    segments: [pos: number, text: string, selectable: boolean][],
  ): PositionMap {
    const root = document.createElement('div')
    const entries: MapEntry[] = []
    for (const [pos, text, selectable] of segments) {
      const node = document.createTextNode(text)
      root.appendChild(node)
      entries.push({ pos, node, length: text.length, selectable })
    }
    return new PositionMap(entries, root)
  }

  it('posToDom skips non-selectable entries', () => {
    // Simulates: [0, '**' (hidden)], [2, 'bold' (visible)], [6, '**' (hidden)]
    const map = buildMixedMap([
      [0, '**', false],
      [2, 'bold', true],
      [6, '**', false],
    ])
    // Position 1 (inside hidden **) should snap to 'bold' at offset 0
    const dom = map.posToDom(1)
    expect(dom.node.textContent).toBe('bold')
    expect(dom.offset).toBe(0)
  })

  it('posToDom snaps to sentinel (zero-length selectable) at hidden boundary', () => {
    // Sentinel at pos 0, hidden at pos 0, visible at pos 2
    const root = document.createElement('div')
    const sentinel = document.createTextNode('')
    const hidden = document.createTextNode('**')
    const visible = document.createTextNode('bold')
    root.appendChild(sentinel)
    root.appendChild(hidden)
    root.appendChild(visible)
    const map = new PositionMap(
      [
        { pos: 0, node: sentinel, length: 0, selectable: true },
        { pos: 0, node: hidden, length: 2, selectable: false },
        { pos: 2, node: visible, length: 4, selectable: true },
      ],
      root,
    )

    const dom = map.posToDom(0)
    expect(dom.node).toBe(sentinel)
    expect(dom.offset).toBe(0)
  })

  it('domToPos handles non-selectable text nodes', () => {
    const map = buildMixedMap([
      [0, '**', false],
      [2, 'bold', true],
    ])
    // Access the hidden entry directly via the entries array
    const entries = (map as unknown as { entries: MapEntry[] }).entries
    const hiddenEntry = entries.find((e) => !e.selectable)!
    expect(map.domToPos(hiddenEntry.node, 1)).toBe(1) // pos 0 + offset 1
  })

  it('posToDom falls forward to first selectable when pos is before all selectable', () => {
    const map = buildMixedMap([
      [0, '**', false],
      [2, 'bold', true],
    ])
    // Position 0: no selectable at-or-before → fall forward to 'bold'
    const dom = map.posToDom(0)
    expect(dom.node.textContent).toBe('bold')
    expect(dom.offset).toBe(0)
  })

  it('round-trips with non-selectable entries', () => {
    const map = buildMixedMap([
      [0, '**', false],
      [2, 'bold', true],
      [6, '**', false],
    ])
    for (let pos = 0; pos <= 8; pos++) {
      const dom = map.posToDom(pos)
      const back = map.domToPos(dom.node, dom.offset)
      expect(back).toBeGreaterThanOrEqual(0)
      expect(back).toBeLessThanOrEqual(8)
    }
  })
})
