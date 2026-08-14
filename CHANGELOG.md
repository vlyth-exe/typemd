# Changelog

All notable changes to TYPEmd are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **WYSIWYG mode** (`mode: 'wysiwyg'`) — always hides raw markdown syntax
  for users unfamiliar with markdown. Combine with toolbar and context menu
  for a full rich-text editing experience.
- **Formatting toolbar** (`toolbar: true`) — toggleable toolbar with buttons
  for bold, italic, code, link, headings, lists, quote, undo/redo. Active
  state reflects cursor position.
- **Context menu** (`contextMenu: true`) — right-click menu with formatting
  options.
- **New commands**: `code` (inline code toggle), `heading1`–`heading3`,
  `bulletList`, `orderedList`, `quote` (block-level toggle commands).
- **`getActiveMarks()`** — returns the set of formatting marks active at the
  cursor position (used by toolbar/context menu, also available to consumers).

## [0.1.0] — 2025-07-08

The first milestone release. A from-scratch, framework-agnostic JavaScript
library for building live, Obsidian-style markdown editors out of ordinary
`<div>` and `<textarea>` elements.

### Added

- **Input engine** — `beforeinput`-based controlled `contentEditable` loop
  with full IME/composition support (CJK input).
- **Tokenizer** — hand-written lexer for headings, paragraphs, bold/italic,
  inline code, links/images, code fences, blockquotes, horizontal rules, and
  bullet/ordered lists.
- **Rendering** — block-structured DOM output with a position map for
  selection save/restore across re-renders.
- **Decorations** — static decorations (hide markers, apply styles) and
  reveal-on-focus (Obsidian-style live preview): raw syntax is shown only
  when the cursor enters the region.
- **Commands** — `bold`, `italic`, `link`, `indent`, `outdent`, `undo`,
  `redo` via `exec()`.
- **Clipboard** — copy and cut with markdown serialization.
- **History** — snapshot-based undo/redo with debounce and size limits.
- **Public API** — `Typemd` class with `getValue()`, `setValue(md, opts?)`,
  `getSelection()`, `setSelection()`, `focus()`, `on()`/`off()` event system
  (with unsubscribe returns), `exec()`, `destroy()`, and static `mount()`.
- **`<textarea>` mounting** — reads `.value`, hides textarea, syncs on every
  change, restores on `destroy()`.
- **`Typemd.version`** — static version string.
- **Placeholder support** — CSS-based placeholder via `data-placeholder`.
- **Read-only mode** — `readOnly` option sets `contentEditable=false`.
- **Theming** — CSS-variable theming with `light`, `dark`, and `auto`
  (via `prefers-color-scheme`) presets.
- **Playground** — interactive demo with theme switching.
- **CI** — GitHub Actions workflow for lint, typecheck, test, and build.

### Changed

- `setValue()` now fires `onChange` by default; pass `{ silent: true }` to
  suppress.

### Known Limitations

- Nested inline marks (`**bold *italic* bold**`) are not supported (flat
  tokenizer).
- Reveal-on-focus operates at line level, not per-token.
- Intra-editor drag/drop is disabled (basic text insert only).
- HTML-to-markdown paste conversion deferred to v0.3.
- Mobile (virtual keyboard + IME) is best-effort, not hardened.

[Unreleased]: https://github.com/vlyth/TYPEmd/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/vlyth/TYPEmd/releases/tag/v0.1.0
