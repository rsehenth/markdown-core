# Stage 11B — Technical reading and line guides

Status: implemented, awaiting owner homologation. Based on the homologated Stage 11A commit `45d46a67`. Version number, installers, signatures and publication are unchanged.

## Delivered

- **Line guides** (off by default): faint theme-colored rules under each visual row in rendered Markdown, Source mode and text files.
- **Word wrap** and **active-line highlight** switches for Source mode and text files (both on by default, as before).
- **Line numbers**: the existing option, unchanged. One number per logical line; wrapped rows get none. Code blocks in rendered Markdown keep their own independent numbering.
- **Line spacing** now also applies to Source mode and text files. The previous rendering there was already 1.6, the default.
- **View menu** in the status bar: guides, line spacing, code font, line numbers, wrap and active line. The same settings are in Preferences. Picking a font there replaces the first family and keeps the fallbacks.
- Strings added in all 14 bundled locales.

## Reused

CodeMirror's line-number, wrapping and active-line options, the existing `sourceCodeLineNumbers`, `codeFontFamily`, `codeFontSize` and `lineHeight` preferences, Element Plus controls and theme variables. No new dependency or visual asset.

## Rendered Markdown line numbers

Not implemented. The Muya engine keeps no source positions, so real source numbers cannot be derived without changing the engine, and numbering rendered rows would show numbers that exist nowhere in the file. Source mode is the numbered view.

## Validation (Windows 11, Node.js 24.24.0, pnpm 10.33.4)

- `pnpm run typecheck` and `pnpm run build:unpack`: passed. ESLint on changed files: no errors, five non-null-assertion warnings in the new spec.
- `vitest related` on the changed files: 308 of 308. Locale and language registry specs: 83 of 83.
- Playwright `technical-reading` (new): passed. Each option and its combinations, logical numbering with a wrapped line, keyboard use of the View menu, cursor accuracy after font and spacing changes, `.log`, `.ini` (CRLF), `.txt` (BOM and CRLF, byte-identical after edit, undo, redo and save), rendered and source Markdown, light, dark and One Dark themes, Wide, Technical and Focus layouts, a 560 px window, search highlights over guides, 150 % and 80 % zoom, persistence across restart and Preferences in Portuguese.
- Playwright, 14 specs covering source mode, the status bar, search, modes and translations (100 cases): 76 passed, 2 skipped, 22 failed. Twenty-one fail on the Stage 11A bundle as well (listed in [the roadmap](../../ROADMAP.md#open-validation-issue)). One source-mode redo case (`parity-source-undo-saved`, PG14) failed once and passed in two repeats, so it is intermittent.
- Impeccable audit and MengTo quality gate on the changed interface: fixed a low-contrast group heading and focus not entering the View menu. The Impeccable detector only pattern-matches `.vue` files.

### Performance against Stage 11A

10,000-line log, median of three runs per variant.

| Measure | 11A | 11B, guides off | 11B, guides on |
| --- | --- | --- | --- |
| Switch to the large tab | 685 ms | 624 ms | 644 ms |
| Keystroke (edit and layout) | 21.6 ms | 21.6 ms | 20.4 ms |

The differences are within run-to-run noise. Longest frame when toggling on that file, one run: active line 20 ms, guides 91 ms, line numbers 204 ms, wrap 262 ms.

### Test run incident

One Playwright invocation used the filter `technical-reading`, which also matched this worktree's folder name and started the full E2E suite. It was stopped partway, but specs that write and clear the system clipboard had already run, so the clipboard content from before the run was lost. Use `e2e.technical-reading` to select the spec.

## Development build

`pnpm run build:unpack`, then `electron-builder --win --x64 --dir --publish never` in `packages/desktop`. The result is `dist/win-unpacked/MarkdownCore.exe`, unsigned and without an installer, with a `markdown-core-user-data` folder beside it so its profile stays apart from an installed copy.

Native modules were not compiled in this worktree: its path exceeds what MSVC accepts. `ced`, `keytar` and `native-keymap` binaries were copied from the Stage 11A worktree, which has an identical lockfile.

## Not validated

- Linux and macOS, right-to-left direction, and printing and export with guides on (they use separate markup).
- `reading-mode` and the other clipboard specs were not run intentionally.

## Known limits

- The source editor renders the whole document, as before: numbers exist for every line, not only visible ones, and toggling numbers or wrap re-lays out large files.
- With wrap off, the horizontal scrollbar is at the end of the document.
- Headings of level 1 and 2 have no guide, because themes already underline them.
