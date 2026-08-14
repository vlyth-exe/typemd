/**
 * Editor selection expressed in flat source-character offsets.
 * `anchor` and `head` may be equal (collapsed cursor).
 */
export interface EditorSelection {
  anchor: number
  head: number
}

/** Flat character offset into the source text (UTF-16 code units). */
export type Pos = number

/** A half-open range of character offsets [start, end). */
export interface Range {
  start: number
  end: number
}

// --- Tokens (SPEC §4.1) -------------------------------------------------

export type TokenType =
  | 'heading'
  | 'paragraph'
  | 'code-block'
  | 'code-inline'
  | 'strong'
  | 'em'
  | 'link'
  | 'image'
  | 'blockquote'
  | 'bullet-list'
  | 'ordered-list'
  | 'list-item'
  | 'task-list-item'
  | 'hr'
  | 'text'

/** A lexer token with source offsets into the raw text. */
export interface Token {
  type: TokenType
  start: number
  end: number
  /** Heading level (1-6), list depth, etc. */
  level?: number
  /** The literal syntax, e.g. "**", "# ", "- ". */
  marker?: string
  /** Nested inline marks (for blocks that can contain inline content). */
  children?: Token[]
}

// --- Decorations (SPEC §4.1, used from Phase 3) -------------------------

export type DecorationKind =
  | 'hide' // do not render the characters (e.g. marker chars)
  | 'dim' // render faintly (raw-syntax-on-focus)
  | 'bold'
  | 'italic'
  | 'mono' // inline code
  | 'block-heading' // promote to heading block style
  | 'link'
  | 'code-block'
  | 'quote'

/** A visual instruction applied to a source range. */
export interface Decoration {
  start: number
  end: number
  kind: DecorationKind
  /** Reveal raw syntax when the selection is within/adjacent to this range. */
  revealOnFocus?: boolean
  /** Extra data (e.g. link URL for `link` decorations). */
  meta?: string
}

// --- Options ------------------------------------------------------------

export interface TypemdOptions {
  initialValue?: string
  theme?: 'auto' | 'light' | 'dark' | string
  /** Editor mode: `'live'` (Obsidian-style reveal-on-focus) or `'wysiwyg'` (always hide raw syntax). */
  mode?: 'live' | 'wysiwyg'
  /** Show a formatting toolbar above the editor. */
  toolbar?: boolean
  /** Enable right-click context menu with formatting options. */
  contextMenu?: boolean
  placeholder?: string
  readOnly?: boolean
  spellcheck?: boolean
  onChange?: (md: string) => void
  onSelectionChange?: (selection: EditorSelection) => void
  onFocus?: () => void
  onBlur?: () => void
}
