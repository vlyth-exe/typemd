# TYPEmd

> A from-scratch, framework-agnostic JavaScript library for building live,
> Obsidian-style markdown editors out of ordinary `<div>` and `<textarea>`
> elements.

```mermaid
graph LR
    A["<textarea>"] --> B[Typemd.mount]
    B --> C[Live Markdown Editor]
    C --> D[Notes app / Blog CMS / Docs tool]
```

---

## Status

**v0.1.0 — core complete.** The editing engine is built and tested: input
handling, tokenization, block-structured rendering, reveal-on-focus live
preview, commands, clipboard, undo/redo, and the public API are all
functional (267 tests passing).

See the [implementation plan](./docs/IMPLEMENTATION.md) for the phase-by-phase
roadmap. Upcoming work: packaging/docs (Phase 7) and extensions (Phase 8).

---

## Why TYPEmd?

Most markdown editors are either **split-pane** (source on the left, rendered
preview on the right) or **WYSIWYG** (rich model with markdown as
import/export). TYPEmd does something different and closer to
[Obsidian](https://obsidian.md)'s **Live Preview**:

- Markdown renders as rich text **inline, as you type**.
- Raw syntax (`#`, `**`, `` ` ``) is revealed only when the cursor enters the
  region, so you can always edit the raw markdown.

| Goal                 | How TYPEmd achieves it                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| Never lose user data | The raw markdown string is the **single source of truth**. Round-tripping is lossless by construction. |
| Drop-in              | Turn a `<textarea>` into an editor with one call — existing forms keep working.                        |
| Framework-agnostic   | No React/Vue/Svelte. Plain DOM + TypeScript.                                                           |
| Themeable            | All visuals via CSS variables.                                                                         |
| Extensible           | Core is small; tables, math, highlight are plugins.                                                    |
| No editor dependency | Built from scratch on `contentEditable` + `beforeinput`.                                               |

See the [architectural rationale](./docs/SPEC.md#2-core-architectural-decision)
for why text-as-source-of-truth was chosen over a rich-AST model.

---

## Install

> Not yet published. Once released:

```bash
npm install typemd
# or: pnpm add typemd / yarn add typemd
```

```js
import { Typemd } from 'typemd'
import 'typemd/typemd.css'
```

A UMD build will also be available for direct `<script>` inclusion.

---

## Quick start

### Turn a `<textarea>` into a live editor

```html
<textarea id="note">
# Hello world

Type **here** and watch it render.</textarea>

<script type="module">
  import { Typemd } from 'typemd'
  import 'typemd/typemd.css'

  Typemd.mount('#note', {
    theme: 'dark',
    onChange: (md) => console.log(md),
  })
</script>
```

The original `<textarea>` keeps its `.value` synced on every change, so
existing forms, serializers, and frameworks continue to work without knowing
an editor is present.

### Attach to a `<div>`

```js
const editor = new Typemd(document.querySelector('#editor'), {
  initialValue: '# Hello',
  extensions: [], // [Typemd.tables(), Typemd.math(), ...] (later)
})

editor.getValue() // → markdown string
editor.setValue('# New content')
editor.destroy()
```

---

## API

```ts
interface TypemdOptions {
  initialValue?: string
  theme?: 'auto' | 'light' | 'dark' | string
  mode?: 'live' | 'wysiwyg'
  toolbar?: boolean
  contextMenu?: boolean
  placeholder?: string
  readOnly?: boolean
  spellcheck?: boolean
  onChange?: (md: string) => void
  onSelectionChange?: (sel: EditorSelection) => void
  onFocus?: () => void
  onBlur?: () => void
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

  // active formatting marks at cursor (for toolbar UIs)
  getActiveMarks(): Set<string>

  // events — on() returns an unsubscribe function
  on(event: 'change', cb: (md: string) => void): () => void
  on(event: 'selectionChange', cb: (sel: EditorSelection) => void): () => void
  on(event: 'focus' | 'blur', cb: () => void): () => void
  off(event: string, cb: (...args: never[]) => void): void

  // commands (programmatic)
  exec(command: string): void

  // lifecycle
  destroy(): void

  // static
  static readonly version: string
  static mount(selector: string | HTMLElement, opts?: TypemdOptions): Typemd
}
```

### Options

| Option           | Type                          | Default     | Description                                              |
| ---------------- | ----------------------------- | ----------- | -------------------------------------------------------- |
| `initialValue`   | `string`                      | `''`        | Initial markdown content (ignored for `<textarea>` mode) |
| `theme`          | `'auto' \| 'light' \| 'dark' \| string` | `'light'`  | Color preset; `auto` follows `prefers-color-scheme`     |
| `mode`           | `'live' \| 'wysiwyg'`          | `'live'`    | `wysiwyg` always hides raw syntax (for non-markdown users) |
| `toolbar`        | `boolean`                     | `false`     | Show a formatting toolbar above the editor               |
| `contextMenu`    | `boolean`                     | `false`     | Enable right-click context menu with formatting options  |
| `placeholder`    | `string`                      | `undefined` | Placeholder text shown when editor is empty              |
| `readOnly`       | `boolean`                     | `false`     | Disables editing (`contentEditable=false`)               |
| `spellcheck`     | `boolean`                     | `false`     | Enables native spellcheck on the surface                 |
| `onChange`       | `(md: string) => void`        | `undefined` | Fired on every text mutation                             |
| `onSelectionChange` | `(sel: EditorSelection) => void` | `undefined` | Fired when cursor/selection moves                     |
| `onFocus`        | `() => void`                  | `undefined` | Fired when editor gains focus                            |
| `onBlur`         | `() => void`                  | `undefined` | Fired when editor loses focus                            |

### Events

Both option callbacks (`onChange`, etc.) and the `on()`/`off()` API are
supported. `on()` returns an unsubscribe function for convenience:

```js
const editor = new Typemd(el, { initialValue: '# Hello' })

// Subscribe — returns an unsubscribe function
const unsub = editor.on('change', (md) => console.log(md))

// Later: unsubscribe
unsub()
// or: editor.off('change', cb)
```

### Commands

```js
editor.exec('bold')       // toggle ** around selection
editor.exec('italic')     // toggle * around selection
editor.exec('code')       // toggle ` around selection
editor.exec('link')       // wrap selection in [text](url)
editor.exec('heading1')   // toggle # heading
editor.exec('heading2')   // toggle ## heading
editor.exec('heading3')   // toggle ### heading
editor.exec('bulletList') // toggle - bullet
editor.exec('orderedList')// toggle 1. numbered list
editor.exec('quote')      // toggle > blockquote
editor.exec('indent')     // indent current line(s)
editor.exec('outdent')    // outdent current line(s)
editor.exec('undo')       // undo last change
editor.exec('redo')       // redo
```

### WYSIWYG mode

For users unfamiliar with markdown, set `mode: 'wysiwyg'`. Raw syntax
(`**`, `#`, `` ` ``) is always hidden — the user interacts purely through
rich text. Combine with `toolbar: true` and `contextMenu: true` for a full
WYSIWYG editing experience:

```js
new Typemd(el, {
  mode: 'wysiwyg',
  toolbar: true,
  contextMenu: true,
  initialValue: '# Hello\n\n**Bold** text',
})
```

In `live` mode (default), raw syntax is revealed when the cursor enters the
region (Obsidian-style). In `wysiwyg` mode, syntax is never shown.

Full spec: [`docs/SPEC.md` §13–14](./docs/SPEC.md#13-public-api).

---

## Markdown support

| Feature          | v0.1 | Notes                        |
| ---------------- | :--: | ---------------------------- |
| Headings         |  ✅  | H1–H6                        |
| Paragraphs       |  ✅  |                              |
| Bold / Italic    |  ✅  | `**bold**` / `*italic*`      |
| Inline code      |  ✅  | `` `code` ``                 |
| Links / Images   |  ✅  | `[text](url)`                |
| Blockquote       |  ✅  | `> quote`                    |
| HR               |  ✅  | `---`                        |
| Bullet / Ordered |  ✅  | Enter continues; empty exits |
| Fenced code      |  ✅  | highlight is an extension    |
| Task lists       |      | v0.2                         |
| Tables           |      | extension                    |
| Math (KaTeX)     |      | extension                    |
| Syntax highlight |      | extension                    |
| Footnotes        |      | later                        |
| Slash commands   |      | extension                    |

---

## Theming

One stylesheet, all values exposed as CSS custom properties under the
`.typemd` scope. Override anything without rebuilding:

```css
.typemd {
  /* surface */
  --typemd-bg: #ffffff;
  --typemd-fg: #1e1e1e;
  --typemd-border: #e0e0e0;
  --typemd-radius: 8px;
  --typemd-padding: 12px 16px;
  --typemd-font-size: 15px;
  --typemd-font-sans: system-ui, sans-serif;
  --typemd-font-mono: ui-monospace, monospace;

  /* accent + element colors */
  --typemd-accent: #7c3aed;
  --typemd-heading-color: inherit;
  --typemd-heading-scale: 1.25;
  --typemd-code-bg: rgba(128, 128, 128, 0.12);
  --typemd-link-color: var(--typemd-accent);
  --typemd-quote-border: var(--typemd-accent);
  --typemd-hr-color: var(--typemd-accent);
  --typemd-marker-dim-opacity: 0.4;
  --typemd-placeholder: #999;
}

.typemd[data-theme='dark'] {
  --typemd-bg: #1e1e1e;
  --typemd-fg: #d4d4d4;
  --typemd-accent: #a78bfa;
  --typemd-border: #3e3e3e;
  --typemd-heading-color: #f0f0f0;
  --typemd-code-bg: rgba(255, 255, 255, 0.08);
  --typemd-placeholder: #666;
}
```

Built-in presets: `light` (default), `dark`, `auto` (follows
`prefers-color-scheme`). Set via the `theme` option or the `data-theme`
attribute on the `.typemd` element.

### Available CSS variables

| Variable                    | Description                              |
| --------------------------- | ---------------------------------------- |
| `--typemd-bg`               | Editor background                        |
| `--typemd-fg`               | Editor text color                        |
| `--typemd-border`           | Border color                             |
| `--typemd-border-width`     | Border width                             |
| `--typemd-radius`           | Border radius                            |
| `--typemd-padding`          | Inner padding                            |
| `--typemd-line-height`      | Line height                              |
| `--typemd-font-size`        | Base font size                           |
| `--typemd-font-sans`        | Sans-serif font stack                    |
| `--typemd-font-mono`        | Monospace font stack                     |
| `--typemd-accent`           | Accent color (links, quotes, HR)         |
| `--typemd-heading-color`    | Heading text color                       |
| `--typemd-heading-scale`    | Heading size scale factor                |
| `--typemd-code-bg`          | Code block/inline background             |
| `--typemd-code-fg`          | Code block/inline text color             |
| `--typemd-link-color`       | Link color                               |
| `--typemd-quote-border`     | Blockquote left border                   |
| `--typemd-hr-color`         | Horizontal rule color                    |
| `--typemd-marker-dim-opacity` | Opacity for dimmed (reveal-on-focus) markers |
| `--typemd-placeholder`      | Placeholder text color                   |

---

## Roadmap

| Milestone | Status    | Delivers                                           |
| --------- | --------- | -------------------------------------------------- |
| **M1**    | ✅ Done   | Raw-markdown editor with a stable cursor           |
| **M2**    | ✅ Done   | Obsidian-style live preview (reveal-on-focus)      |
| **M3**    | ✅ Done   | Undo, clipboard, full `<textarea>` API             |
| **M4**    | In progress | Publishable npm package + theming + docs         |
| **M5**    | Planned   | Extensions: tables, math, syntax highlight, search |

See the [full phase-by-phase plan](./docs/IMPLEMENTATION.md).

---

## How it works (the 30-second version)

Every keystroke runs a synchronous loop:

1. **Intercept** input via `beforeinput` and `preventDefault` — the browser
   never mutates the DOM.
2. **Mutate** the raw markdown string at the right offsets.
3. **Tokenize** the text into typed spans with source offsets.
4. **Decorate** those spans based on the current selection (reveal-on-focus).
5. **Render** to the DOM and **restore the cursor** through a position map.

The hard parts — **position mapping** and **selection save/restore** — are
solved first, because everything else is additive once they work. Full
breakdown: [`docs/SPEC.md`](./docs/SPEC.md).

---

## Documentation

- [**Specification**](./docs/SPEC.md) — the _what_: architecture, data models,
  every subsystem.
- [**Implementation Plan**](./docs/IMPLEMENTATION.md) — the _how/when_: tech
  stack, project layout, phased roadmap, risk register, testing strategy.

---

## Contributing

Not yet accepting external contributions while the core stabilizes. Once M1
lands, contribution guidelines and a dev setup guide will be added. In the
meantime, the [implementation plan](./docs/IMPLEMENTATION.md) is the source of
truth for direction.

### Local dev (once scaffolded)

```bash
pnpm install
pnpm dev          # playground at localhost:5173
pnpm typecheck
pnpm lint
pnpm test
```

---

## License

[MIT](./LICENSE)
