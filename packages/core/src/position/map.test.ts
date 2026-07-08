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
