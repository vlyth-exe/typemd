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

## ⚠️ Status

**Pre-implementation.** TYPEmd is currently in the design phase. The
[specification](./docs/SPEC.md) and [implementation plan](./docs/IMPLEMENTATION.md)
are complete; the editing core is not yet built. This README describes the
intended API and behavior.

Track progress against the milestones in
[docs/IMPLEMENTATION.md](./docs/IMPLEMENTATION.md).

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
class Typemd {
  constructor(el: HTMLElement, opts?: TypemdOptions)

  getValue(): string
  setValue(md: string): void

  focus(): void
  getSelection(): EditorSelection
  setSelection(sel: EditorSelection): void

  on(event: 'change' | 'selectionChange' | 'focus' | 'blur', cb: Function): () => void
  off(event: string, cb: Function): void

  exec(command: string, ...args: unknown[]): void
  destroy(): void
}

namespace Typemd {
  export function mount(selector: string | HTMLElement, opts?: TypemdOptions): Typemd
}
```

Full option list and extension interface:
[`docs/SPEC.md` §13–14](./docs/SPEC.md#13-public-api).

---

## Theming

One stylesheet, all values exposed as CSS custom properties under the
`.typemd` scope. Override anything without rebuilding:

```css
.typemd {
  --typemd-bg: #ffffff;
  --typemd-fg: #1e1e1e;
  --typemd-accent: #7c3aed;
  --typemd-font-mono: ui-monospace, monospace;
}

.typemd[data-theme='dark'] {
  --typemd-bg: #1e1e1e;
  --typemd-fg: #d4d4d4;
}
```

Built-in presets: `light`, `dark`, `auto` (follows `prefers-color-scheme`).

---

## Roadmap

| Milestone | Status    | Delivers                                           |
| --------- | --------- | -------------------------------------------------- |
| **M1**    | In design | Raw-markdown editor with a stable cursor           |
| **M2**    | Planned   | Obsidian-style live preview (reveal-on-focus)      |
| **M3**    | Planned   | Undo, clipboard, full `<textarea>` API             |
| **M4**    | Planned   | Publishable npm package + theming + docs           |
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

TBD (MIT or Apache-2.0 — to be decided before first publish).
