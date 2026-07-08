import type { Token } from '../model/types'
import { canHaveInline, tokenizeBlocks } from './block'
import { tokenizeInline } from './inline'

export { tokenizeBlocks } from './block'
export { tokenizeInline } from './inline'
export { splitLines, isBlankLine, type Line } from './lines'

/**
 * Full tokenizer: produces block tokens with inline children.
 *
 * Block tokens carry `[start, end)` offsets. For blocks that can contain
 * inline marks (paragraph, heading, list-item, blockquote), `children` is
 * populated with inline tokens whose offsets are relative to the full text.
 *
 * The block list alone is sufficient for Phase 2 rendering (raw text).
 * The inline children are consumed from Phase 3 (decorations).
 */
export function tokenize(text: string): Token[] {
  const blocks = tokenizeBlocks(text)
  for (const block of blocks) {
    if (canHaveInline(block.type)) {
      block.children = tokenizeInline(text, block.start, block.end)
    }
  }
  return blocks
}
