# Stage 11C: formatting side panel

Status: homologated by the owner on 2026-12-24. Base: `dev/1.2.0` at `1686e62d` (Stage 11B, fast-forwarded on approval).

## Delivered

- A formatting panel at the top right of the document area, collapsed by default. The title bar button opens and closes it; the `»` button in its header hides it. The state persists across restarts and applies to every window.
- **Text**: bold, italic, underline, strikethrough, inline code, link, H1 to H6.
- **Paragraph**: bullet, numbered and task lists, quote. Alignment buttons are disabled with an explanation.
- **Insert**: table (existing size dialog), code block, separator, image, math block, HTML block, front matter.
- **Active state**: buttons are highlighted (`aria-pressed`) for the inline formats and block type at the cursor or selection. Commands the application menu would refuse there (inside code, math, HTML, front matter or a table, or across several blocks) are disabled, and their tooltip says so.
- **Appearance**: text font and size, code font and size, line spacing, document layout, maximum width, code block wrapping, line guides, and for source and text files line numbers, wrap and active line.
- Fixed in the shared controls: choosing a code font in the status bar View menu reopened the list, because the select was wrapped in a `label`.

## Document integrity

| Control | Written to the file |
| --- | --- |
| Text, paragraph and insert buttons | Yes, through the existing editor commands, as Markdown or the HTML the engine already edits (`<u>`) |
| Appearance controls | No, preferences only |
| Paragraph alignment | No: Markdown has none, so it is disabled. Table column alignment stays in the table toolbar |

Editing buttons are disabled for TXT, INI, CFG, CONF and LOG files, in Reading mode and in Source mode. Appearance controls stay available.

## Validation (Windows 11, Node.js 24.16.0, pnpm 10.33.4)

Only Windows was tested, by owner decision.

- `pnpm run typecheck` and `pnpm run build:unpack`: passed. ESLint on changed files: no errors; non-null-assertion warnings in the new spec.
- `vitest related` on the changed files: 147 of 147 on the first pass; the final pass had 146, with `window-layout-storage` over its 5 s limit. That spec passed 3 of 3 alone and also times out on the unchanged base `1686e62d`, so it is timing-sensitive and not caused by this stage. Locale, i18n and preference specs: 102 of 102.
- Playwright `format-panel` (new, one scenario): passed. Open and hide from both buttons, selection kept, bold with undo and redo; italic, underline, strikethrough, inline code, link, H2, H6, lists, quote, code block, separator, math block, HTML block, front matter and image each applied and undone, keyboard use, BOM and CRLF byte-identical after format and undo, appearance controls, Reading and Source modes, five plain-text formats unchanged on disk, light, dark and One Dark themes, Wide, Technical and Focus layouts, a right-hand outline, a 640 px window with the find bar, the document notice row, persistence across two restarts and Portuguese.
- After the owner's review added the active state: `pnpm run typecheck` passed, ESLint had no errors, `vitest related` on the changed files passed 153 of 153, and the new `format-panel-action-state` and `locale-validation` specs passed 82 of 82.
- Playwright `format-panel`, now two scenarios: passed. The second checks that each cursor position highlights exactly its own button (bold, italic, strikethrough, inline code, underline, link, H1, H3, the three lists, quote, table, code block), that nothing stays highlighted in Source or Reading mode, disabled states and their tooltips, apply and undo, and table insertion: accepting the dialog, typing in cells, saving, reopening, editing and saving again, with the surrounding text preserved.
- Playwright `technical-reading`, `outline-layout-regressions`, `document-outline` and `workspace-tabs-layouts`, rerun because the View menu and the editor layout changed: 14 of 14.
- Impeccable and MengTo quality gates, applied to the rendered screenshots: fixed number fields that looked disabled, bright step-button dividers and an unreadable disabled width field in dark themes, mismatched label sizes and a horizontal scrollbar.

### Test notes

- The clipboard was not used. The new spec replaces the clipboard functions of the main process and the renderer with counters and requires zero calls.
- The test window is visible on the desktop. A physical mouse over it moved the pointer off a button before its tooltip delay, so the spec retries the hover.
- Undo in the formatted view is driven through the menu item: synthetic `Ctrl+Z` does not reach the menu accelerator.

## Development build

`pnpm run build:unpack`, then `electron-builder --win --x64 --dir --publish never` in `packages/desktop`. The result is `dist/win-unpacked/MarkdownCore.exe` at the repository root, unsigned and without an installer, with a `markdown-core-user-data` folder beside it so its profile stays apart from an installed copy.

Smoke test of the packaged executable, over the Chromium debugging port with a temporary profile and document: the panel starts hidden, opens with all 26 tool icons and hides again.

Screenshots of the run are in `dist/stage11c-screenshots` (not committed).

Native modules were not compiled in this worktree (path too long for MSVC): `ced`, `keytar`, `native-keymap` and the Electron runtime were copied from the Stage 11B worktree, which has an identical lockfile.

## Not validated

- Linux and macOS, right-to-left direction, screen readers.
- Applying H1, H3, H4 and H5, which share the H2 and H6 code path.
- Active state for math, HTML and front matter blocks and for GitHub alerts in the running application; the unit spec covers the mapping.

## Known limits

- Existing engine behavior, not changed here: the first edit of a document rewrites it from the engine's model, which drops the blank line between adjacent lists of different kinds (bullet, numbered, task). Text and Markdown structure are unchanged. It happens the same with the panel closed and the command run from the menu.
- Highlight, superscript, subscript, inline math and clear formatting are not in the panel; they remain in the menu and the floating toolbar.
- The Focus layout is not offered in the panel's layout list, since Focus hides the panel.
- Alignment buttons are permanently disabled; they exist to explain why.
