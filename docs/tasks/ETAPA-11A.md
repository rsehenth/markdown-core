# Stage 11A — Workspace, tabs and reading layouts

Status: homologated by the owner on 2026-12-23. Branch `dev/1.2.0`, based on the public 1.1.0 commit `9b155507`. Version number, installers, signatures and publication are unchanged.

## Delivered

- Tab bar on by default: file-type icons, folder hints for same-named files, unsaved marker, close and new-tab buttons, keyboard navigation and tab roles. The active tab stays in view when the window or side bar changes width.
- Full path above the tabs, with a tooltip; middle folders shrink first and fold into "…" below 760 px, where New, Open, Save and Print move into one "File actions" button. Never-saved documents say so instead of showing a path.
- Layouts: **Document** (previous behaviour), **Wide** (window width), **Technical Editor** (window width, left aligned), **Focus** (side bar and outline hidden). Selector in the status bar and in Preferences > Appearance.
- Strings added in all 14 bundled locales.

## Homologation fixes

- A document with no file on disk reads "Not saved to disk" in the status bar instead of "Saved".
- Tab bar visibility is a global preference. It was window state, so opening a file from the system or a new window brought a hidden bar back.
- Quick clicks on different side bar files could leave an earlier preview open. The path check is asynchronous and the request was recorded after it. This predates 1.2.0.
- Narrow windows kept New, Open, Save and Print only in the application menu; they are now one click away. The extra button clipped the drive letter at 560 px, also fixed.
- The status bar no longer runs past a narrow window. Its unwrappable items widened the editor column; the bar now sizes to the column. Below 700 px of its own width it drops format and character count, and below 480 px also mode and line count, with the layout selector as an icon. Format and line count are in the statistics popover, which now also opens with keyboard focus.
- Below 760 px the title bar drops "Not saved to disk", which had cut the document name; the status bar keeps it.
- The E2E helpers that open folders and files emitted on `ipcMain`, which the application stopped listening to in 1.1.0. They now run the real commands with a stubbed dialog.

## Reused

Existing tab strip, drag reorder, tab context menu (including close others), save prompts, session restore, breadcrumb, file-icon component, toolbar dropdown styling, Preferences select and width variables. No new dependency or visual asset.

## Behaviour to review

- Profiles from 1.1.0 get the tab bar once. Hiding it applies to every window and persists.
- Focus is a layout and is separate from the existing View > Focus Mode (paragraph dimming). Advanced focus belongs to Stage 11D.
- Layouts are a single global preference, not per window or per file type. Per-type defaults are in the [roadmap backlog](../../ROADMAP.md#backlog).

## Validation (Windows 11, Node.js 24.24.0, pnpm 10.33.4)

- `pnpm run typecheck`: passed. ESLint on changed files: no errors; only existing non-null-assertion warnings.
- `vitest related` on the files changed by the homologation fixes: 375 of 375 passed with `--maxWorkers=4`. At default parallelism the first test of `window-layout-storage` exceeds its 5 s timeout while importing the store; the untouched 1.1.0 commit does the same.
- Playwright `workspace-tabs-layouts`: passed. It covers multiple tabs, Markdown, log and configuration files, keyboard switching, the four layouts, side bar, unchanged bytes on disk, unsaved close with cancel, untitled documents, light and dark themes, a 560 px window with its file actions, a hidden tab bar surviving a start from a file, session restore with an unsaved draft and the Preferences control in Portuguese.
- Playwright `status-bar-narrow`: passed. Portuguese, never-saved document, at 1500 px and 560 px with the side bar open and collapsed, including the longest statistics label. It overflowed by 129 px before the fix.
- With the repaired helpers, `issue-2395-preview-tabs` (single click, double click, pinning, rapid clicks), `issue-5581-tabbar-visibility`, `file-icons` and `session-recovery-multi` pass. Eight cases in three other specs that use the helpers fail with the same values on the untouched 1.1.0 commit (listed in [the roadmap](../../ROADMAP.md#open-validation-issue)).
- Impeccable audit of the changed components: fixed a low-contrast folder hint and a tooltip that could not appear inside the window drag region. The detector ran in text-only mode on Vue files. A MengTo quality-gate review (`no-ai-design-slop`) of the narrow layout found the status bar limit below.

## Development build

`pnpm run build:unpack`, then `electron-builder --win --x64 --dir --publish never` in `packages/desktop`. The result is `dist/win-unpacked/MarkdownCore.exe`, unsigned, with no installer. An empty `markdown-core-user-data` folder beside it keeps its profile apart from an installed copy. It was smoke-tested: it starts and writes only there.

## Not validated

- Linux and macOS, native title bar mode, right-to-left direction, printing and export under each layout, and drag reorder (unchanged code).
- Hovering the path tooltip by hand: automated tests cannot see native tooltips.
- `reading-mode` Playwright spec, which uses the real clipboard.
- No performance benchmark. The change adds CSS, one computed list of folder hints and a resize observer on the tab strip.

## Known limits

- With side bar and outline both open in a very narrow window, the document still scrolls horizontally, as in 1.1.0.
