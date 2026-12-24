# Stage 11D: reading presets, focus reading and reading position

Status: approved by the owner on 2026-12-24 with two adjustments, both delivered; stage closed. Base: `dev/1.2.0` at `c8fd56c9` (Stage 11C, fast-forwarded on approval).

## Delivered

### Reading presets

| Preset | Text | Line height | Paragraph spacing | Side margin | Maximum width | Code and text files |
| --- | --- | --- | --- | --- | --- | --- |
| Comfortable | Open Sans 17 px | 1.7 | 0.8 em | 50 px | 760 px | 15 px |
| Compact | Open Sans 14 px | 1.4 | 0.3 em | 32 px | 1000 px | 13 px |
| Extended reading | Georgia 19 px | 1.8 | 1.1 em | 64 px | 640 px | 16 px |
| Technical | Open Sans 15 px | 1.5 | 0.6 em | 40 px | 960 px | 14 px |

- The selector is in the formatting panel, the status bar View menu and Preferences > Appearance, with each preset's name, a text sample and its size and line height.
- A preset writes the same preferences the panel and Preferences already edit. Themes, code themes and layouts are not touched. Wide and Technical Editor keep the full width.
- The active preset is derived from the values, so editing any of them reads as **Custom**. An untouched profile is Custom and looks as before.
- Choosing a preset saves the typography it replaces; choosing Custom brings it back. Only the latest such setup is kept.
- New preferences, editable in the panel and in Preferences > Appearance: paragraph spacing and side margin. At their defaults no style is applied.
- Lists keep their shape: tight lists stay tight, and inside any list the paragraph spacing can tighten items but never push them more than 0.5 em apart.

### Focus reading

- Entered from a status bar button, the View menu or the command palette ("View: Focus Reading").
- Hides the tab bar, side bar, outline, formatting panel and status bar, and uses the Focus column. A bottom bar shows reading progress, text size, preset, paragraph highlight and exit.
- The state belongs to one window and is never stored. Text size and preset changed there are not saved and are undone on exit.
- Escape leaves, unless a find bar, dialog, menu, tooltip or editor popup is open. Asking for a panel also leaves.
- The paragraph highlight reuses the engine's focus mode. Reading mode has no caret, so there the clicked block is highlighted.
- The block at the top of the screen stays in place when the view changes.

### Reading position

- When a document is closed or its window closes, its position is kept in the profile's local storage and restored the next time it is opened. Documents restored by the session keep using the session.
- The record holds the path, scroll offsets, caret position, folded outline entries and a SHA-256 of the content. No document text is kept, and nothing is written while scrolling.
- Limited to the 200 most recently closed documents. A document read from the top is forgotten.
- If the content changed outside the application, the scroll offset is still applied and the caret is not.
- **Preferences > General** has a switch. Turning it off clears the history at the next close.

## Document integrity

Nothing in this stage writes to documents. Presets are preferences, and the focus view and the position history are application state.

## Fixed during the stage

- The panel and the View menu shared one radio group name, so checking a preset in one unchecked it in the other.
- Escape could leave the focus view while a dialog was still fading in.
- With paragraph highlight on, Reading mode dimmed the whole document.
- Paragraph spacing overrode the engine's tight lists and spread their items.
- The new status bar button overflowed a narrow window with the side bar open; below 480 px the entry is in the View menu only.

## Validation (Windows 11, Node.js 24.16.0, pnpm 10.33.4)

Only Windows was tested, by owner decision.

- `pnpm run typecheck` and `pnpm run build:unpack`: passed. ESLint on changed files: no errors.
- `vitest related` on the changed source files: 282 of 282. New spec `reading-presets`: 9 of 9. Locale and preference-file specs passed with it.
- Playwright `reading-presets-focus` (new): passed. Untouched profile; each preset's computed size, margin and width with theme colors unchanged; Custom restoring the original presentation; Wide layout and dark theme under a preset; focus entry by button, keyboard and View menu; hidden and restored interface; progress; temporary text size and preset with the preferences file unchanged; highlight in Editing and Reading; Escape with the find bar and a dialog; text files; position after close, external change and restart; the switch turned off; documents byte-identical.
- Playwright regressions: `format-panel`, `session-recovery-single`, `session-recovery-multi`, `issue-2395-preview-tabs`, `issue-5412-sidebar-restore`, `status-bar-narrow`, `workspace-tabs-layouts`, `technical-reading`, `outline-layout-regressions` and `document-outline` passed. The first run found two failures: the status bar overflow above, and a `technical-reading` assertion on which View menu control receives focus. The menu now focuses the selected preset, its new first control, and the assertion was updated to match.
- Impeccable audit (detector: no findings) and the MengTo `no-ai-design-slop` gate on the screenshots: fixed low-contrast preset values, bright native radios in dark themes, small focus bar targets, lost keyboard focus on entry and exit, and a statistics popover outliving the hidden status bar.

The clipboard was not used. The new spec replaces the clipboard functions of the main process and the renderer with counters and requires zero calls.

### Closing adjustments

- `pnpm run typecheck` and `pnpm run build:unpack`: passed. ESLint on changed files: no errors. `vitest related` on the changed source files: 15 of 15.
- Playwright `reading-presets-focus`, now two scenarios: passed. The new one covers Preferences > Appearance (presets and both sliders acting on the open document) and the spacing of tight, loose, nested and task lists.
- Playwright `format-panel`, `technical-reading` and `workspace-tabs-layouts`: passed.
- A focus view assertion that compared the first partly visible block failed once the lists changed height: a narrower gap let the previous paragraph show above the kept block. It now checks that the same block stays at the same height within 3 px, on entry and exit.

## Development build

`pnpm run build:unpack`, then `electron-builder --win --x64 --dir --publish never` in `packages/desktop`. The result is `dist/win-unpacked/MarkdownCore.exe` at the repository root, unsigned and without an installer, with an empty `markdown-core-user-data` folder beside it. Screenshots are in `dist/stage11d-screenshots` (not committed).

## Not validated

- Linux and macOS, right-to-left direction, screen readers.
- Georgia is a system font; where it is missing, Extended reading falls back to a generic serif.
- No benchmark on very large documents. Progress reads two element positions per frame while scrolling in the focus view.

## Known limits

- The reading position is a pixel offset. After a preset, width or window size change it is approximate. Anchor-based restoring is planned for Stage 11E.
- The focus view keeps the title bar, and its text size is the only zoom; window zoom is unchanged.
- Navigation history and bookmarks are Stage 11E.
