# TYPEmd — Technical Specification

| Field     | Value                              |
| --------- | ---------------------------------- |
| Project   | TYPEmd                             |
| Version   | 0.1.0 (draft)                      |
| Status    | Pre-implementation                 |
| Type      | Browser JS/TS library (framework)  |
| License   | TBD                                |

---

## 1. Overview

TYPEmd is a dependency-light JavaScript/TypeScript library that converts
ordinary `<div>` or `<textarea>` elements into **live, Obsidian-style markdown
editors**.

"Live" means markdown is rendered inline as rich text *as the user types* —
`# Hello` visually becomes a large heading, `**bold**` renders bold — and the
raw syntax is revealed only when the cursor enters the affected region. This is
**not** a split-pane (source | preview) editor.

The library is designed to be embedded into **note-taking apps, blog CMSes,
comment systems, documentation tools, and journaling apps** without requiring
the host application to adopt a particular framework.

### 1.1 Target Use Cases

- Note-taking applications (primary).
- Blog / CMS content editors.
- Comment and message composers.
- In-app documentation editors.
- Static-site generator content entry.

### 1.2 Design Principles

1. **Never lose user data.** Round-tripping markdown must be lossless. The raw
   text is the single source of truth.
2. **Drop-in.** A `<textarea>` should become an editor with one call and keep
   working with existing forms.
3. **Framework-agnostic.** No React/Vue/Svelte dependency. Plain DOM + TS.
4. **Themeable.** All visuals via CSS variables; ship one stylesheet.
5. **Extensible.** Core is small; features (tables, math, code highlight) are
   plugins.
6. **From-scratch editing core.** Built directly on the platform
   `contentEditable` + `beforeinput` primitives — no ProseMirror/Lexical/Slate.

---

## 2. Core Architectural Decision

There is a fundamental fork in editor design. TYPEmd chooses **B**.

### Option A — Rich AST as source of truth (Notion-style)

The document is a tree of blocks/marks. Markdown is parsed in and serialized
out. **Risk:** lossy round-trips; unknown constructs get dropped or altered.

### Option B — Raw text as source of truth + decorations (Obsidian-style) ✅

The markdown string is **never transformed** by the editor. The editor only
*overlays visual decorations* on spans of the raw text, and reveals the raw
syntax when the cursor is near. Because the text is immutable from the
renderer's perspective, **round-tripping is lossless by construction.**

> Rationale: TYPEmd's primary use case (notes, CMS content) makes silent data
> loss unacceptable. Option B also most faithfully reproduces the Obsidian
> "live preview" feel the project is named for.

---

## 3. Architecture Overview

```mermaid
graph TD
    UI[User input<br/>keyboard / IME / paste]
    UI --> BI[beforeinput handler<br/>preventDefault]
    BI --> PM[Position map<br/>DOM range -> source pos]
    PM --> TM[Text mutation<br/>edit raw text at offsets]
    TM --> TOK[Tokenizer<br/>text -> tokens w/ offsets]
    TOK --> DEC[Decorator<br/>tokens + selection -> decorations]
    DEC --> REN[Renderer<br/>decorations -> DOM]
    REN --> SMAP[Position map<br/>source pos -> DOM range]
    SMAP --> SEL[Selection restore]
    SEL --> UI
```

Every keystroke runs this loop. The loop is synchronous within a frame. The
two position-map boxes are the same subsystem used in both directions.

---

## 4. Document Model

The source of truth is a plain string. Auxiliary structures are derived from
it and are **disposable** — they can always be rebuilt from the text.

### 4.1 Core types

```ts
/** The authoritative document content. */
text: string

/** A range of characters in `text`. Half-open: [start, end). */
interface Range { start: number; end: number }

/** A lexer token with source offsets. */
interface Token {
  type: TokenType
  start: number
  end: number
  level?: number        // heading level, list depth, etc.
  marker?: string       // the literal syntax, e.g. "**", "# "
  children?: Token[]    // nested inline marks
}

type TokenType =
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

/** A visual instruction applied to a source range. */
interface Decoration {
  start: number
  end: number
  kind: DecorationKind
  /** Reveal raw syntax when the selection is within/adjacent to this range. */
  revealOnFocus?: boolean
}

type DecorationKind =
  | 'hide'            // do not render the characters (e.g. marker chars)
  | 'dim'             // render faintly (raw-syntax-on-focus)
  | 'bold'
  | 'italic'
  | 'mono'            // inline code
  | 'block-heading'   // promote to heading block style
  | 'link'
  | 'code-block'
  | 'quote'

/** Flat character offset into `text`. */
type Pos = number

/** Editor selection expressed in source positions. */
interface EditorSelection {
  anchor: Pos
  head: Pos    // alias: focus
}
```

### 4.2 Block vs inline structure

Although the source of truth is flat text, the renderer groups tokens into
**blocks** (separated by `\n\n` or block-level markers like `#`, ```` ``` ````,
`>`) and **inline** content within blocks. The tokenizer emits a flat token
stream; a second pass groups it into a block tree purely for rendering
convenience. The block tree is *always* derivable from tokens and is never
authoritative.

### 4.3 Line model

For performance and cursor math, TYPEmd maintains a derived **line index** — an
array of `{start, end}` offsets for each line, recomputed on edits that change
newlines. This turns "line N, column C" into a flat position in O(1).

---

## 5. Tokenizer

Converts `text` → `Token[]`, where every token carries accurate `[start, end)`
source offsets. **Offsets are mandatory** — without them decorations are
impossible.

### 5.1 Strategy

- **Phase 1 (learning):** hand-written tokenizer for a Markdown subset
  (headings, paragraphs, strong/em/code-inline, fenced code, blockquote, HR,
  bullet/ordered lists).
- **Phase 2 (correctness):** adopt `markdown-it` as the tokenizer, consuming
  its token stream + source maps, and discarding its HTML renderer.

Either way, the output is the same `Token[]` shape defined in §4.1.

### 5.2 Incremental tokenization (optimization, later)

Re-tokenizing the entire document per keystroke is acceptable up to ~2k lines.
Beyond that, an incremental tokenizer re-lexes only the affected block(s) and
patches token offsets downstream. Deferred until profiling demands it.

### 5.3 Error tolerance

Tokenization must **never throw** on malformed input. Unrecognized syntax is
emitted as `text` tokens. The document always renders.

---

## 6. Editing Surface

A controlled `contentEditable`. **The browser is never allowed to mutate the
DOM.** TYPEmd owns the DOM; the browser only reports *intent*.

### 6.1 The `beforeinput` contract

```ts
surface.addEventListener('beforeinput', (e: InputEvent) => {
  e.preventDefault()                       // browser never touches the DOM
  const target = e.getTargetRanges()[0]    // StaticRange of intended edit
  const { start, end } = domRangeToPos(target)   // -> source offsets
  switch (e.inputType) {
    case 'insertText':           applyEdit(start, end, e.data ?? ''); break
    case 'insertReplacementText': applyEdit(start, end, e.data ?? ''); break
    case 'insertParagraph':      applyEdit(start, end, '\n'); break
    case 'insertLineBreak':      applyEdit(start, end, '\n'); break
    case 'deleteContentBackward': applyEdit(start, max(0, start - 1), ''); break
    case 'deleteContentForward':  applyEdit(start, start + 1, ''); break
    case 'deleteWordBackward':    applyEdit(start, wordBoundaryBack(start), ''); break
    case 'deleteWordForward':     applyEdit(start, wordBoundaryFwd(start), ''); break
    case 'insertFromPaste':       handlePaste(start, end, e); break
    case 'insertFromDrop':        handleDrop(start, end, e); break
    default: /* log + ignore */ break
  }
})
```

`applyEdit` mutates `text` and triggers the update loop.

### 6.2 Why `beforeinput` (not reading the DOM after `input`)

Once a `contentEditable` mutates, the browser inserts arbitrary `<div>`,
`<br>`, `<b>`, normalizes whitespace, and auto-corrects. Recovering intent
from that is intractable. `beforeinput` reports intent *before* mutation and
is `preventDefault`-able. This is the same primitive ProseMirror and Lexical
rely on.

### 6.3 IME / composition

`beforeinput` does **not** fire reliably during CJK/IME composition. TYPEmd
must:

1. On `compositionstart`, enter a **composition state** and stop applying
   text edits.
2. Buffer `compositionupdate` data for display.
3. On `compositionend`, apply the final composed string as a single `applyEdit`
   and exit composition state.

Failing this breaks Chinese/Japanese/Korean input entirely.

### 6.4 Surface DOM structure

```
<div class="typemd" contenteditable="true" spellcheck="false">
  <div class="typemd-inner">
    ...decorated content (spans, headings, code blocks)...
  </div>
</div>
```

`spellcheck`, `autocorrect`, `autocomplete`, and `autocapitalize` are forced
off. The editor is explicitly a code-like surface.

---

## 7. Position Mapping

The hardest subsystem. Required in **both** directions:

- `domRangeToPos(range)` — for translating `beforeinput` targets.
- `posToDom(pos)` — for restoring the selection after render.

### 7.1 The mapping problem

A single source character can expand to several DOM nodes once decorated
(`**bold**` → hidden `*`, hidden `*`, `<b>bold</b>`, hidden `*`, hidden `*`).
Hidden (`display:none`) nodes cannot hold a selection, so a naive offset walk
fails.

### 7.2 Solution: render-time position map

On every render, TYPEmd builds a **`PositionMap`** alongside the DOM:

```ts
interface PositionMap {
  /** Ordered entries: source offset -> DOM caret placement. */
  entries: MapEntry[]
}
interface MapEntry {
  pos: number
  node: Node
  offset: number          // text-node char offset, or child index in element
  /** true if this position is currently selectable (not inside a hidden span). */
  selectable: boolean
}
```

- `posToDom(pos)` finds the nearest selectable entry at-or-before `pos`.
- `domToPos(range)` walks the entry list to find the source offset for a given
  `(node, offset)`.

This map is rebuilt every render. It is the single most fiddly component.

### 7.3 Zero-width sentinels

Where decorations meet but no real character exists (e.g., between two
hidden-mark regions), TYPEmd inserts **zero-width text nodes** as selectable
anchors so the cursor has somewhere legal to sit. These are tracked and
stripped before serialization (they are never in `text`, only in the DOM).

---

## 8. Rendering & Reconciliation

### 8.1 Naive renderer (Phase 1)

On every edit:

1. Save current selection as source positions.
2. Rebuild the editor DOM from decorations.
3. Build the `PositionMap`.
4. Restore the selection via `posToDom`.

Works well up to a few hundred lines. **Build this first.** The selection
save/restore is mandatory even here — without it the cursor jumps to the start
of the document on every keystroke.

### 8.2 Incremental reconciler (later)

For large documents, full re-render per keystroke is too slow. A reconciler
diffs the previous decoration tree against the new one and patches only the
changed blocks. Scope of change is bounded by the affected block(s) from
incremental tokenization. Deferred until performance demands it.

### 8.3 Render determinism

For the same `(text, selection)` the rendered DOM must be **byte-identical**
across runs. Determinism is required for diffing, for stable focus tests, and
for the position map to be trustworthy.

---

## 9. Decorations & Live Preview (the Obsidian feel)

The differentiating feature. From `tokens` + the current `selection`, the
decorator computes `Decoration[]`.

### 9.1 The reveal-on-focus rule

A token is rendered **rich** when the selection is *outside* it, and **raw**
(dimmed syntax) when the selection is *inside or adjacent* to it.

| Construct        | Selection elsewhere (rich)         | Selection inside (raw)            |
| ---------------- | ---------------------------------- | --------------------------------- |
| `# Heading`      | `<h1>` with `# ` hidden            | `# Heading` with `#` dimmed       |
| `**bold**`       | `<strong>bold</strong>`            | `**bold**` with `*` dimmed        |
| `` `code` ``     | `<code>code</code>`                | `` `code` `` with `` ` `` dimmed  |
| `[x](u)`         | `<a>text</a>`                      | `[text](url)` raw, dimmed         |
| code fence       | `<pre><code>…</code></pre>`        | raw ```` ``` ```` + content        |

### 9.2 Focus-adjacency

"Adjacent" includes the token boundary characters, so moving the cursor *into*
a region flips it to raw *before* the cursor lands on a hidden character —
avoiding the cursor getting trapped in an unselectable hidden span.

### 9.3 Click-to-edit

Clicking a rendered (rich) block must convert the click coordinates to a
source position, flip that block to raw mode for the focused line/block, and
place the cursor at the clicked offset.

### 9.4 Known edge cases

- Hidden spans are non-selectable; rely on sentinels + focus-adjacency.
- Selection spanning a decoration boundary must partially reveal.
- Bidirectional text and emoji (multi-codepoint) must not corrupt offsets —
  operate on **UTF-16 code units** consistently, or code points with a single
  chosen unit everywhere. Pick one and enforce it project-wide.

---

## 10. Selection Model

```ts
interface SelectionController {
  get(): EditorSelection            // source positions
  set(sel: EditorSelection): void   // push to DOM
  saveBeforeRender(): void
  restoreAfterRender(): void
}
```

`window.getSelection()` is read-only-ish truth; TYPEmd keeps its own
`{anchor, head}` as the authoritative selection and pushes it to the DOM after
every render. The native selection is treated as an output, not an input,
except during `beforeinput` target reading and pointer events.

---

## 11. Keyboard, Clipboard, Drag/Drop

### 11.1 Keybindings (handled separately from `beforeinput`)

| Key                  | Behavior                                            |
| -------------------- | --------------------------------------------------- |
| `Tab` / `Shift+Tab`  | Indent / outdent current line (list or code)        |
| `Enter` (in list)    | Continue list; empty item exits list                |
| `Cmd/Ctrl+B`         | Toggle `**...**` around selection                   |
| `Cmd/Ctrl+I`         | Toggle `*...*` around selection                     |
| `Cmd/Ctrl+K`         | Insert link template                                |
| `Cmd/Ctrl+Z`         | Undo                                                |
| `Cmd/Ctrl+Shift+Z`   | Redo                                                |
| Arrow keys           | Cross decoration boundaries via position map        |

Inline format toggles edit the **raw text** (insert/remove markers), never the
DOM formatting — because text is the source of truth.

### 11.2 Clipboard

- **Copy:** emit **plain markdown** for the selection range (read
  `text.slice(sel.start, sel.end)`). Also write an HTML rendering as a
  secondary format for pasting into rich apps.
- **Paste:** insert the clipboard text raw; let the tokenizer/decorator handle
  it. HTML-to-markdown conversion is a **later** enhancement.

### 11.3 Drag/drop

Treat as a delete + insert at the drop target position. v1 may disable
intra-editor DnD and only support paste.

---

## 12. History (Undo/Redo)

### 12.1 Phase 1 — snapshot-based

```ts
interface HistoryState {
  stack: { text: string; selection: EditorSelection }[]
  index: number
}
```

On each **committed** edit (debounced — coalesce consecutive `insertText`
within ~400ms into one entry), push `{text, selection}`. Undo = `index--` and
restore; Redo = `index++`. Selection **must** be part of the snapshot or undo
feels broken.

### 12.2 Phase 2 — branching / patch-based

Store reversible diffs instead of full snapshots; support undo branches
(Obsidian-style). Optimization for large docs; deferred.

### 12.3 Limits

- Cap history depth (configurable, default 500) to bound memory.
- Snapshot on structure-changing edits (Enter, delete across blocks) even
  within the coalesce window.

---

## 13. Public API

```ts
interface TypemdOptions {
  initialValue?: string
  theme?: 'auto' | 'light' | 'dark' | string
  extensions?: Extension[]
  placeholder?: string
  readOnly?: boolean
  spellcheck?: boolean         // default false
  onChange?: (md: string) => void
  onSelectionChange?: (sel: EditorSelection) => void
}

class Typemd {
  constructor(el: HTMLElement, opts?: TypemdOptions)

  // content
  getValue(): string
  setValue(md: string, opts?: { silent?: boolean }): void

  // selection
  focus(): void
  getSelection(): EditorSelection
  setSelection(sel: EditorSelection): void

  // lifecycle
  destroy(): void

  // events
  on(event: 'change' | 'selectionChange' | 'focus' | 'blur', cb: Function): () => void
  off(event: string, cb: Function): void

  // commands (programmatic)
  exec(command: string, ...args: unknown[]): void
}

namespace Typemd {
  export function mount(selector: string | HTMLElement, opts?: TypemdOptions): Typemd
  export const version: string
}
```

### 13.1 `<textarea>` mounting

When the target is a `<textarea>`:

1. Read `.value` as `initialValue`.
2. Hide the textarea (`display:none` or visually hidden).
3. Mount the editor into the same parent, after the textarea.
4. **Write back to `.value` on every change** so existing forms, serializers,
   and frameworks keep working without knowing the editor exists.
5. On `destroy`, restore the textarea.

### 13.2 `<div>` mounting

When the target is a `<div>`, TYPEmd takes ownership of its contents.
`getValue()` is the canonical way to read the markdown.

---

## 14. Plugin / Extension System

```ts
interface Extension {
  name: string
  /** Register custom token rules (regex + token factory). */
  tokenize?: (text: string) => Token[]
  /** Transform the decoration list before render. */
  decorate?: (decorations: Decoration[], ctx: DecorateContext) => Decoration[]
  /** Add keybindings. */
  keymap?: () => Record<string, Command>
  /** React to text mutations. */
  onChange?: (ctx: ChangeContext) => void
  /** Inject styles/class names. */
  styles?: string
}
```

Built-in extensions ship separately and are opt-in:

- `typemd/tables`
- `typemd/math` (KaTeX)
- `typemd/highlight` (Shiki / Prism)
- `typemd/task-lists`
- `typemd/slash-commands`
- `typemd/search`

---

## 15. Theming

- One base stylesheet `typemd.css` (≈ single file, ~small).
- All colors, fonts, spacing, radii exposed as **CSS custom properties** under
  a `.typemd` scope, prefixed `--typemd-`.
- Three built-in presets: `light`, `dark`, `auto` (via `prefers-color-scheme`).
- Consumers override by setting CSS variables — no rebuild required.

```css
.typemd {
  --typemd-bg: #ffffff;
  --typemd-fg: #1e1e1e;
  --typemd-accent: #7c3aed;
  --typemd-font-mono: ui-monospace, monospace;
  --typemd-heading-scale: 1.25;
  /* ... */
}
.typemd[data-theme="dark"] { --typemd-bg: #1e1e1e; --typemd-fg: #d4d4d4; }
```

---

## 16. Packaging & Distribution

- **Language:** TypeScript (strict).
- **Build:** Vite library mode → ESM + UMD + `.d.ts`.
- **No framework runtime dependency.** `markdown-it` (Phase 2) and per-feature
  libs (KaTeX, Shiki) are **peer/optional** and tree-shakeable.
- **Bundle target:** core < 40 KB gzipped (excluding optional extensions).
- **Module entry:** `import { Typemd } from 'typemd'`.
- **CSS:** `import 'typemd/typemd.css'` (side-effect style; also ship a CDN
  UMD build with inlined styles).

---

## 17. Markdown Feature Support Matrix

| Feature           | v0.1 | v0.2 | Later | Notes                          |
| ----------------- | :--: | :--: | :---: | ------------------------------ |
| Headings          |  ✅  |      |       |                                |
| Paragraphs        |  ✅  |      |       |                                |
| Bold / Italic     |  ✅  |      |       |                                |
| Inline code       |  ✅  |      |       |                                |
| Links / Images    |  ✅  |      |       |                                |
| Blockquote        |  ✅  |      |       |                                |
| HR                |  ✅  |      |       |                                |
| Bullet / Ordered  |  ✅  |      |       | Enter continues; empty exits   |
| Fenced code       |  ✅  |      |       | highlight is an extension      |
| Task lists        |      |  ✅  |       | checkbox toggle                |
| Tables            |      |  ✅  |       | extension                      |
| Math (KaTeX)      |      |      |  ✅   | extension                      |
| Syntax highlight  |      |      |  ✅   | Shiki extension                |
| Footnotes         |      |      |  ✅   |                                |
| Slash commands    |      |      |  ✅   | extension                      |

---

## 18. Performance Targets

| Metric                              | Target                          |
| ----------------------------------- | ------------------------------- |
| Keystroke latency (docs < 1k lines) | < 16 ms (one frame)             |
| Keystroke latency (docs ~5k lines)  | < 50 ms (after incremental tok) |
| Initial mount (10 kB markdown)      | < 100 ms                        |
| Core bundle (gzipped)               | < 40 KB                         |
| Memory (10k-line doc)               | < 50 MB                         |

---

## 19. Browser Support

Baseline: **last 2 versions of evergreen browsers** (Chrome, Edge, Firefox,
Safari). Requires:

- `beforeinput` / `InputEvent.getTargetRanges()` — all modern evergreen.
- `compositionstart/update/end`.
- `ResizeObserver`, `IntersectionObserver`.
- ES2020 + CSS custom properties.

Mobile (iOS Safari, Android Chrome): **best-effort in v0.1**, hardened in v0.3.
The virtual keyboard + IME path is the main mobile risk.

---

## 20. Glossary

- **Decoration** — a visual instruction applied to a source range (hide/dim/
  bold/...).
- **Position Map** — render-time table mapping source offsets ↔ DOM carets.
- **Reveal-on-focus** — showing raw syntax only when the cursor is near.
- **Sentinel** — zero-width DOM node used as a legal cursor anchor between
  hidden decorations.
- **Surface** — the `contentEditable` element that receives input.
- **Token** — a typed span of the raw text with source offsets.
- **Round-trip** — `text → model → text` returning the original string
  unchanged.
- **Coalescing** — merging rapid consecutive edits into one history entry.
