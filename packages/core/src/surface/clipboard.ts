import { tokenize } from '../tokenize'
import { decorate } from '../decorate/decorator'
import { renderToDom } from '../render/render'

/**
 * Clipboard helpers (SPEC §11.2).
 *
 * Copy emits plain markdown as the primary format and an HTML rendering as a
 * secondary format for pasting into rich-text applications. Paste inserts the
 * clipboard text raw — HTML-to-markdown conversion is deferred (SPEC §11.2).
 */

/**
 * Render a markdown string to an HTML string suitable for the clipboard.
 *
 * Uses the full tokenize → decorate → render pipeline with no selection (so
 * all markers are hidden), producing clean semantic HTML (`<strong>`,
 * `<code>`, `<h1>`, etc.) with hidden marker spans set to `display:none`.
 */
export function renderMarkdownHtml(md: string): string {
  const blocks = tokenize(md)
  const decorations = decorate(blocks, md, undefined)
  const container = document.createElement('div')
  renderToDom(container, md, blocks, decorations)
  return container.innerHTML
}
