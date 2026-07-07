/**
 * Editor selection expressed in flat source-character offsets.
 * `anchor` and `head` may be equal (collapsed cursor).
 */
export interface EditorSelection {
  anchor: number
  head: number
}

export interface TypemdOptions {
  initialValue?: string
  theme?: 'auto' | 'light' | 'dark' | string
  placeholder?: string
  readOnly?: boolean
  spellcheck?: boolean
  onChange?: (md: string) => void
  onSelectionChange?: (selection: EditorSelection) => void
}
