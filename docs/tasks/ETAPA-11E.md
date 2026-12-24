# Stage 11E — Smart navigation and anchored reading positions

Status: implemented, awaiting owner homologation. Base: `dev/1.2.0` fast-forwarded from `c8fd56c9` (Stage 11C) to `8b2bceb5` (Stage 11D); the homologated commits 11A–11D were preserved without merge commits. Version number, installers, signatures and publication are unchanged.

## Delivered

### Anchored reading positions

- Reading positions now store an anchor next to the existing pixel offsets in `DocumentViewState`: rendered Markdown anchors use the heading identity (level, index, occurrence, short text fingerprint), block type/fingerprint, block offset within the section and relative offset inside the block; text and configuration files use the logical line and relative offset. Document text itself is not stored, only short fingerprints.
- Restoring prefers the anchor and uses the stored pixel offset clamped to the scroll range only as a fallback. The anchor is applied even when an external edit changed the content hash; caret/selection restoration still requires the matching hash.
- Session checkpoints persist the anchors through the snapshot codec and restore them on a full restart; the local last-position history uses the same records.
- Preset, font, spacing, width, layout, sidebar/outline visibility and zoom changes keep the reading place through the existing `keepReadingPlace` helper; preset batches now update all typography keys together.
- User scrolling cancels late restores through the existing interaction epoch and pending-navigation guard.

### Personal bookmarks

- Per-document bookmarks are stored only in local storage (`markdownCore.bookmarks`), keyed by file path or `untitled:<documentId>`.
- The compact Navigation popover in the status bar lists the current document's bookmarks: add at the current position, jump, inline rename and remove. Bookmarks can also be added from the command palette (`edit.add-bookmark`) and View > Navigation.
- Storage is bounded to 200 documents and 50 bookmarks per document; names are trimmed and capped at 120 characters; malformed records are ignored; empty records are removed.
- Records follow rename and Save As through the existing tab path change and relocate to the new key. Modified or removed files fall back to the stored pixel offset when an anchor no longer resolves.
- No Markdown, TXT, LOG, INI, CFG, CONF or configuration file receives bookmark markers.

### Navigation history

- A bounded per-window in-memory history (60 entries) records only deliberate navigation: heading clicks, search-result navigation, bookmark jumps, Go to Line and find previous/next. Small scroll movements are not recorded.
- Back and Forward are available in the Navigation popover, View > Navigation, the command palette and default shortcuts: `Alt+Left`/`Alt+Right` on Windows and Linux, `Command+[`/`Command+]` on macOS. Forward entries clear on a new navigation; closed tabs are pruned.
- Cross-tab navigation switches through the existing tab update flow and applies the target after the session view restore settles, preserving the other tabs and their stored selections.

### Go to Line

- An inline compact prompt in the editor area for Markdown Source mode and TXT, LOG, INI, CFG and CONF files, using CodeMirror's real logical line numbers. It validates the entered line against `1..count` and shows the range on error.
- Entry points: the status bar line count button when available, Edit > Go to Line (`goToLineMenuItem`), and the command palette.
- `Ctrl+G` was evaluated and not reassigned: it is `paragraph.order-list` on Windows and Linux and `edit.find-next` on macOS. The command has an empty default and remains bindable in keyboard settings. Rendered Markdown shows that Go to Line is unavailable because the engine keeps no source positions.
- Source mode selection and outer-container scrolling reuse the existing CodeMirror navigation helpers; the command also records history.

### Find in Open Documents

- The existing sidebar search panel now has a Folders / Open Documents scope switch. The command, Edit menu (`findInOpenDocumentsMenuItem`) and the Navigation popover open the panel in Open Documents scope.
- Search scans only the live `tab.markdown` values of open tabs, including unsaved changes. Matches are grouped per document with an occurrence count; untitled and same-named documents are identified by their tab names, with an `Unsaved` hint for dirty tabs. The disk is never scanned automatically.
- Searches run in line chunks, yield every 200 lines, can be cancelled through the existing cancel control, and are bounded to 1,000 matches per document and 5,000 total. Cancelled and limited runs show a message instead of hiding the state.
- Clicking a match switches to its tab when needed and sets a source range through the active source editor or the rendered Muya selection. The document remains unmodified, open tabs stay open and other selections persist.

### Copy section and section folding

- The outline context menu now offers **Copy Section as Markdown** and **Collapse/Expand Section**.
- Section boundaries are computed from ATX and Setext headings, skipping front matter and fenced code, and include the heading plus all subordinate headings/content until the next equal-or-higher heading. Copied text is raw Markdown with trailing separator blank lines trimmed and no line numbers, guides or UI artifacts. Copy uses the existing clipboard IPC and never writes files.
- Section folding reuses the engine's existing heading fold state. Only two thin public wrappers were added to `Muya` (`setHeadingFold`, `getHeadingFold`); `toggleFold`, `revealElement`, `unfoldAllSections` and per-tab fold restoration already existed from earlier work. Folds are transient and are never serialized to Markdown or undo history.
- Search matches, bookmarks and anchor navigation reveal folded content through `revealElement`; outline toggles keep the reading place where possible and refresh the active heading. No deep Muya changes were required.
- Setext headings remain unfolded because the existing fold support is ATX-only; the outline fold action is disabled for them. This is a known limitation, not a proposed engine redesign.

### Current heading in the outline

- The existing active-heading highlight continues to follow the visible section during rendered and Source-mode scrolling.
- Automatic outline scrolling pauses while the user wheels, clicks or uses the keyboard in the outline itself, keeping the user's list position; document wheel/pointer/keyboard navigation resumes following. An outline-triggered fold refreshes the current heading after preserving the reading place.

### Visual review and design

- New UI reuses existing theme variables, popover styling, Element Plus controls and official Element Plus icons (`Guide`, `ArrowLeft`, `ArrowRight`, `EditPen`, `Close`, `Plus`, `Position`, `Search`). No new visual assets were created, so Sculta was not required.
- The new controls live in existing surfaces: the status bar Navigation popover, the status bar line count, the outline context menu and the existing sidebar search panel. No permanent bar was added per feature; themes, skins, presets, layouts and Focus mode remain unchanged.
- Impeccable detector ran on the changed `.ts`/`.vue` files (44 files) in regex-only mode with no findings; element-level rules were not available for source-only scans. Real screenshots were inspected and the no-slop/MengTo quality gate was applied. Fixes from that review: removed the raw temporary path line under open-document results in favor of an `Unsaved` hint, preserved the reading place and refreshed the current heading when folding an offscreen outline section.

## Document integrity

| Action                                          | Writes to documents or configuration files |
| ----------------------------------------------- | ------------------------------------------ |
| Reading positions, anchors, session checkpoints | No; profile `state/`, local storage        |
| Bookmarks and navigation history                | No; local profile storage only             |
| Go to Line, search navigation, current heading  | No                                         |
| Collapse/expand section                         | No; transient fold state only              |
| Copy section                                    | No; clipboard IPC only                     |
| Presets, width, zoom                            | No; preferences only                       |

BOM, LF/CRLF, encoding and unsaved edits are untouched; the E2E scenario verifies byte-identical originals for Markdown, TXT (CRLF) and INI (CRLF) files.

## Validation

Environment: Windows development machine, pnpm 10.33.4, Node.js 26.15.1. The project engines support Node 22.12/24; pnpm logged an unsupported-engine warning for Node 26.15.1, and all commands below passed under it. Only Windows was tested, by owner decision.

- `pnpm run typecheck`: passed.
- `pnpm run build:unpack`: passed.
- ESLint on changed desktop files: no errors; two non-null-assertion warnings in the new E2E spec. Muya ESLint on `src/muya.ts`: no errors.
- Unit tests:
  - New `smart-navigation.spec.ts` (18 tests) and `application-state-anchor.spec.ts` (2 tests): 20 passed. Covers text fingerprints, rendered/source anchor capture and resolution, layout/content shifts, fallbacks, malformed anchors, bookmark CRUD/bounds/relocation, history back/forward/prune, Markdown section boundaries, open-document search grouping/errors/limits/cancellation, and snapshot anchor persistence.
  - Existing related specs (source-mode TOC, TOC keys/navigation, document view state, reading presets, locale validation, startup session): 174 passed.
  - Keybinding/menu/preference specs: 25 passed.
  - Muya heading fold specs: 29 passed.
- Playwright `smart-navigation` (new, 2 scenarios): passed. Covers anchored reading position after live preset/width changes and after close/reopen with a different preset and layout; text-file logical line anchor after font/width change; external edit anchor; session restore after force exit; Go to Line in text/config and Markdown Source mode, logical line and invalid input; bookmarks add/list/rename/remove/jump across documents and history back/forward; unsaved edits in two tabs counted by Find in Open Documents with grouped counts and result navigation across tabs and history; collapsed section content preserved and copied as complete Markdown; search reveal of folded content; nested section copy boundary; outline highlight pause while browsing the outline; byte-identical original files; all clipboard access mocked (no real clipboard reads/writes).
- Playwright regression set (7 specs, 19 tests: reading presets/focus, document outline, outline layout regressions, narrow status bar, format panel, workspace tabs/layouts, search prefill): 18 passed, 1 failed. The failure is pre-existing: `search-prefill-from-selection` selects `fox ` (with trailing space) under Electron 45 / Chromium 156; the same selection occurs on the untouched older 1.1.0 build `dec102af` in an existing worktree. It is recorded in the roadmap open validation issue and not modified here.
- Playwright session persistence regressions (`session-recovery-single`, `close-tabs-view-regressions`, 23 tests): 23 passed.
- Unpacked build: `electron-builder --win --x64 --dir --publish never` passed; `dist/win-unpacked/MarkdownCore.exe` is unsigned and has no installer, with an empty `dist/win-unpacked/markdown-core-user-data` folder beside it. A packaged smoke run over a local DevTools port with a temporary isolated profile loaded a Markdown file, showed the editor, status bar and outline, and wrote only to that profile; a real screenshot is in `dist/stage11e-screenshots/08-unpacked-build.png` (not committed). The temporary profile was removed and no process was left running.

Screenshots of the E2E run are in `dist/stage11e-screenshots` (not committed): live preset/width anchor, reopened anchor after layout change, text-file anchor, bookmarks popover, open-document search, search-result navigation, collapsed section, and the unpacked build.

## Not validated

- Linux and macOS, right-to-left layout, screen readers.
- Printing and styled/PDF export while sections are folded; the engine's existing fold state is transient and existing Muya tests assert folds do not change Markdown state/history, and the E2E copies a collapsed section intact.
- Live window-resize drag tracking of the anchor (stored anchors restore after layout changes; live window resize keeps the browser's pixel scroll until reopened).
- Real cancellation UI under an extremely large file (service cancellation and bounds are unit-tested; the UI reuses the existing sidebar cancel control).
- Keyboard-shortcut binding of Go to Line through the keybindings page (the command is listed with an empty default; existing keybinding specs pass).

## No changes to documents

All validation asserted byte-identical original files. No installer, signature, tag, push or publication was produced, and Stage 11F was not started; awaiting owner homologation.
