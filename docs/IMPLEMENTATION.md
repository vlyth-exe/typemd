# TYPEmd — Implementation Plan

Companion to [`SPEC.md`](./SPEC.md). This document covers **how and when** to
build TYPEmd: tech stack, project layout, a phased roadmap with concrete
deliverables and acceptance criteria, a risk register, and a testing strategy.

| Field   | Value              |
| ------- | ------------------ |
| Version | 0.1.0              |
| Status  | Core complete (M4) |

---

## 1. Tech Stack

| Concern            | Choice                                   | Why                                       |
| ------------------ | ---------------------------------------- | ----------------------------------------- |
| Language           | TypeScript (strict)                      | Library consumers expect types            |
| Build              | Vite (library mode)                      | Fast DX, ESM+UMD+d.ts, trivial config     |
| Type decl bundler  | `tsc` / vite-plugin-dts                  | Emit `.d.ts`                              |
| Testing            | Vitest + jsdom + Playwright (e2e)        | Unit on DOM, e2e for real input           |
| Lint/format        | ESLint + Prettier                        | Convention                                |
| Markdown tokenizer | hand-written (v0.1) → markdown-it (v0.2) | Learn first, then adopt for correctness   |
| Package manager    | pnpm                                     | Fast, disk-efficient, good monorepo story |
| Commit convention  | Conventional Commits                     | Enables changelog/release automation      |
| Release            | Changesets                               | Library versioning + changelog            |

**Deliberate non-dependencies:** React/Vue/Svelte (framework-agnostic),
ProseMirror/Lexical/Slate (we are building the core from scratch), a CSS
framework (ship plain CSS + variables).

---

## 2. Project Structure (target)

```
typemd/
├── docs/
│   ├── SPEC.md
│   └── IMPLEMENTATION.md
├── packages/
│   └── core/
│       ├── src/
│       │   ├── index.ts                 # public API entry
│       │   ├── editor.ts                # Typemd class + mount()
│       │   ├── options.ts
│       │   ├── model/
│       │   │   ├── types.ts             # Token, Decoration, Pos, Selection
│       │   │   ├── document.ts          # text + line index + derived state
│       │   │   └── lines.ts             # line offset index
│       │   ├── tokenize/
│       │   │   ├── index.ts             # tokenize(text) -> Token[]
│       │   │   ├── block.ts             # headings, code fences, lists, quote
│       │   │   └── inline.ts            # strong, em, code, links
│       │   ├── surface/
│       │   │   ├── surface.ts           # contentEditable + beforeinput
│       │   │   ├── input.ts             # inputType -> applyEdit dispatch
│       │   │   ├── composition.ts       # IME handling
│       │   │   └── clipboard.ts
│       │   ├── position/
│       │   │   ├── map.ts               # PositionMap build + query
│       │   │   ├── dom-to-pos.ts
│       │   │   └── pos-to-dom.ts
│       │   ├── render/
│       │   │   ├── render.ts            # decorations -> DOM (naive)
│       │   │   ├── reconcile.ts         # (later) incremental
│       │   │   └── dom-builder.ts
│       │   ├── decorate/
│       │   │   ├── decorator.ts         # tokens + selection -> Decoration[]
│       │   │   └── reveal.ts            # reveal-on-focus logic
│       │   ├── selection/
│       │   │   └── selection.ts         # save/restore + EditorSelection
│       │   ├── history/
│       │   │   └── history.ts           # snapshot stack (v0.1)
│       │   ├── commands/
│       │   │   └── format.ts            # toggle bold/italic/link
│       │   └── extensions/
│       │       └── extension.ts         # Extension interface + registry
│       ├── styles/
│       │   └── typemd.css               # base + CSS variables
│       ├── tests/
│       │   ├── unit/                    # tokenize, positions, history
│       │   └── e2e/                     # Playwright typing scenarios
│       └── package.json
├── playground/
│   ├── index.html                      # dev harness: textarea + div demos
│   └── main.ts
├── .gitignore
├── .eslintrc.cjs
├── .prettierrc
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── package.json
└── README.md
```

A monorepo (`packages/core` + future `packages/tables`, etc.) is set up from
day one even though only `core` exists, so the extension story is real and not
retrofitted.

---

## 3. Roadmap (Phases)

Phases are ordered so that **each milestone is independently shippable and
testable.** Do not skip the ordering — Phase 2 is the foundation everything
else depends on.

### Phase 0 — Project Scaffold _(≈ 0.5 day)_

**Deliverables**

- pnpm workspace, `packages/core` with TS strict + Vite.
- `playground/index.html` with a textarea and a div demo target.
- ESLint + Prettier + Vitest config.
- `docs/SPEC.md`, `docs/IMPLEMENTATION.md` committed.
- CI placeholder (lint + typecheck + test on push).

**Acceptance**

- `pnpm dev` opens the playground.
- `pnpm typecheck`, `pnpm lint`, `pnpm test` all pass (empty suite).

---

### Phase 1 — Input Spike _(≈ 1–2 days)_

**Goal:** prove the controlled-`contentEditable` loop intercepts every input
and keeps an internal `text` string correct — _before_ any rendering.

**Deliverables**

- `surface.ts`: contentEditable div, `beforeinput` handler with
  `preventDefault` on all inputTypes.
- `input.ts`: dispatch table mapping `inputType` → text mutation.
- `composition.ts`: IME composition state machine.
- Internal `text` updated on every edit; logged / mirrored to a sibling
  `<pre>` for verification.
- No rendering, no cursor management — just prove text stays correct.

**Acceptance**

- Typing, deleting (char/word), Enter, paste all update `text` correctly.
- Typing with an IME (test Japanese hiragana) produces correct `text`.
- The browser DOM never diverges into random `<div>`/`<br>` soup (it stays
  empty/raw because we `preventDefault`).

**Exit criterion:** `text` is reliably the single source of truth.

---

### Phase 2 — Tokenizer + Naive Render + Selection Survival _(≈ 3–5 days)_

> This is the make-or-break milestone. If this works, the project is viable.

**Deliverables**

- Hand-written tokenizer (`block.ts`, `inline.ts`) for: headings, paragraphs,
  strong, em, inline code, links, images, blockquote, HR, bullet/ordered
  lists, fenced code. All tokens carry `[start, end)`.
- `PositionMap` (`position/map.ts`) with `posToDom` + `domToPos`.
- Naive full renderer (`render.ts`): tokens → DOM, **raw markdown only** (no
  decorations yet, no reveal-on-focus).
- `selection.ts`: save selection → source positions before render; restore
  after render via position map.
- Update loop wired end-to-end: input → mutate text → tokenize → render →
  restore selection.

**Acceptance**

- Type into the editor; cursor stays where expected (no jump to start).
- Click to place cursor anywhere; it lands correctly.
- Arrow keys move through the document sensibly.
- Select a range, type to replace — works.
- Edit at start/middle/end of a line, across line breaks — cursor stable.
- Round-trip: type arbitrary markdown, `getValue()` returns exactly it.

**Exit criterion:** a usable raw-markdown editor with a stable cursor.

---

### Phase 3 — Static Decorations _(≈ 2–3 days)_

**Goal:** render markdown as rich text (always-on; no reveal-on-focus yet).

**Deliverables**

- `decorator.ts`: tokens → `Decoration[]`.
- Renderer applies decorations: `#` → heading block, `**x**` → `<strong>`,
  `` `x` `` → `<code>`, links → `<a>`, etc. Marker chars hidden when rendered.
- Zero-width sentinels at decoration seams so the cursor has legal anchors.
- Position map updated to account for hidden spans + sentinels.

**Acceptance**

- Document visibly renders as rich markdown.
- Cursor still survives renders and lands in legal positions.
- Editing inside a rendered region still mutates `text` correctly (markers
  re-appear as needed because we re-tokenize every edit).
- `getValue()` still returns the exact raw markdown.

---

### Phase 4 — Reveal-on-Focus (Obsidian feel) _(≈ 3–5 days)_

**Goal:** the signature mechanic. Rich when cursor is away; raw when near.

**Deliverables**

- `reveal.ts`: per-token decision based on whether the selection intersects /
  is adjacent to the token's range.
- Decorator becomes selection-aware; re-runs on selection change (not just
  text change).
- Click-to-edit: clicking a rendered block flips that block to raw and places
  the cursor at the clicked offset.
- Focus-adjacency so the cursor never lands inside a hidden span.

**Acceptance**

- `# Heading` renders as a heading; cursor on that line shows `# Heading` with
  `#` dimmed.
- Same for `**bold**`, `` `code` ``, links.
- Moving the cursor smoothly transitions rich ↔ raw without cursor loss.
- Selecting across a boundary partially reveals.

**Exit criterion:** it _feels_ like Obsidian's live preview.

---

### Phase 5 — Commands, Clipboard, History _(≈ 2–3 days)_

**Deliverables**

- Keybindings: Tab/Shift+Tab indent, Enter-in-list continuation, Cmd+B/I/K.
- Inline format toggles operate on raw text (insert/remove markers).
- Clipboard: copy emits plain markdown (+ HTML secondary); paste inserts raw.
- Undo/redo: snapshot-based history with coalescing; selection in snapshots.

**Acceptance**

- Cmd+B wraps/removes `**` around selection.
- Tab indents a line; Enter continues/exits lists.
- Copy from editor, paste into a plain `.md` file → valid markdown.
- Undo/redo restores both text and cursor; rapid typing coalesces.

---

### Phase 6 — Public API & `<textarea>` Mounting _(≈ 1–2 days)_

**Deliverables**

- `Typemd` class + `Typemd.mount()` per spec §13.
- `<textarea>` mode: read value, hide textarea, sync `.value` on change,
  restore on destroy.
- `<div>` mode.
- Events: `change`, `selectionChange`, `focus`, `blur`.
- `readOnly`, `placeholder`.

**Acceptance**

- `Typemd.mount('#ta')` turns a textarea into an editor; submitting the parent
  `<form>` sends the current markdown.
- `editor.getValue()/setValue()` round-trip.
- `destroy()` cleanly removes the editor and restores the original element.

---

### Phase 7 — Packaging, Theming, Docs _(≈ 2 days)_ ✅

**Deliverables**

- Vite library build: ESM + UMD + `.d.ts` + source maps.
- `typemd.css` with full CSS-variable theming; light/dark/auto presets
  (`auto` via `prefers-color-scheme`).
- `README.md` with quick start + full API reference + theming variable table.
- `LICENSE` (MIT) + `CHANGELOG.md`.
- Demo site (playground) deployed via GitHub Pages.
- npm publish-ready (`publishConfig`, `prepack`/`postpack` for monorepo file copy).

**Acceptance**

- `pnpm build` produces `dist/` with types + source maps.
- Consuming in a fresh Vite project via `npm link` works.
- Theme switch in playground flips light/dark/auto via CSS variables only.
- `npm publish --dry-run` includes `README.md`, `LICENSE`, and `dist/`.

---

### Phase 8 — Extensions & Hardening _(ongoing)_

- `markdown-it` tokenizer adoption (replace hand-written, keep Token shape).
- Incremental tokenizer + reconciler for large docs.
- Extensions: tables, task-lists, math (KaTeX), highlight (Shiki), slash
  commands, search.
- Mobile hardening (virtual keyboard, IME).
- Accessibility pass (ARIA, screen reader semantics).
- Performance budget enforcement + benchmarks.

---

## 4. Risk Register

| #   | Risk                                          | Likelihood |  Impact  | Mitigation                                                               |
| --- | --------------------------------------------- | :--------: | :------: | ------------------------------------------------------------------------ |
| 1   | Position mapping bugs corrupt cursor          |    High    |   High   | Build it in Phase 2; heavy unit tests + e2e typing scenarios             |
| 2   | Selection lost across re-renders              |    High    |   High   | Mandatory save/restore from Phase 2; dedicated test suite                |
| 3   | IME composition breaks CJK input              |   Medium   |   High   | Dedicated composition state machine in Phase 1; test with real IME       |
| 4   | Hidden spans make cursor positions illegal    |    High    |  Medium  | Zero-width sentinels + focus-adjacency reveal rule                       |
| 5   | Round-trip data loss                          |    Low     | Critical | Text-as-source-of-truth model guarantees it by construction              |
| 6   | Performance collapse on large docs            |   Medium   |  Medium  | Naive renderer first (correct); incremental deferred with benchmarks     |
| 7   | UTF-16 vs code-point offset confusion (emoji) |   Medium   |  Medium  | Pick UTF-16 code units project-wide; enforce in `string` helpers + tests |
| 8   | `beforeinput` browser inconsistencies         |    Low     |  Medium  | e2e matrix across Chrome/Firefox/Safari; inputType fallback table        |
| 9   | Scope creep (too many features in v0.1)       |   Medium   |  Medium  | Strict feature matrix (§17); extensions are post-v0.1                    |

---

## 5. Testing Strategy

### 5.1 Layers

| Layer  | Tool                            | What it covers                                         |
| ------ | ------------------------------- | ------------------------------------------------------ |
| Unit   | Vitest                          | Tokenizer output + offsets, position map math, history |
| DOM    | Vitest+jsdom                    | Render output, selection save/restore, decorations     |
| E2E    | Playwright                      | Real typing/IME/clipboard in real browsers             |
| Visual | (manual/Playwright screenshots) | Reveal-on-focus transitions                            |
| Perf   | Vitest bench                    | Keystroke latency vs document size                     |

### 5.2 Critical test categories

- **Round-trip fuzz:** generate random valid markdown, render, `getValue()`,
  assert equality. Run thousands of cases.
- **Offset integrity:** every token's `[start, end)` must index into `text`
  and reconstruct the exact substring `=== token.marker + content`.
- **Cursor stability:** scripted typing sequences, assert selection position
  after each keystroke.
- **IME suite:** composition scenarios (commit, cancel, multi-keystroke).
- **Golden render snapshots:** for fixed `(text, selection)` inputs, DOM must
  be deterministic (supports reconciliation later).

### 5.3 Definition of Done (per phase)

- All acceptance criteria met.
- New code has unit/DOM tests; bug fixes add a regression test.
- `pnpm typecheck && pnpm lint && pnpm test` green.
- No regressions in cursor-stability or round-trip suites.

---

## 6. Milestones (shippable)

| Milestone | Phases | What you can show                             | Status   |
| --------- | ------ | --------------------------------------------- | -------- |
| **M1**    | 0–2    | Raw-markdown editor with a stable cursor      | ✅ Done  |
| **M2**    | 3–4    | Obsidian-style live preview                   | ✅ Done  |
| **M3**    | 5–6    | Usable library: undo, clipboard, textarea API | ✅ Done  |
| **M4**    | 7      | Publishable npm package + theming + docs      | ✅ Done  |
| **M5**    | 8      | Extensible platform (tables, math, etc.)      | Planned  |

**M1 is the most important milestone.** Everything before it is risk reduction;
everything after it is feature accrual on a proven core.

---

## 7. Open Decisions (resolve before/within each phase)

- [x] UTF-16 code units vs code points as the position unit — decided: UTF-16 code units (Phase 2).
- [ ] Adopt `markdown-it` in Phase 8 vs keep hand-written — decide after
      correctness gaps appear.
- [x] Intra-editor drag/drop: support or disable in v0.1 — disabled.
- [x] HTML-to-markdown paste conversion: scoped to v0.3.
- [x] License (MIT vs Apache-2.0) — decided: MIT.
- [x] Branding/visual identity for the demo site — minimal wordmark + version badge, no custom logo.

---

## 8. Immediate Next Action

Phases 0–7 are complete (M1–M4). The next highest-value work is Phase 8 —
Extensions & Hardening: adopt `markdown-it` for CommonMark compliance, build
the extension system (tables, math, syntax highlight, search), and harden
mobile + accessibility.
