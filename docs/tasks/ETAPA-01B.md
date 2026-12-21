# Stage 01B — Final adjustments

Status: **approved by the owner.** Stage 02 has not started.

Stage 01 (`ETAPA-01.md`) was technically approved with reservations; this stage addresses them. No dependency was added; `pnpm-lock.yaml`, `LICENSE`, the Git configuration and the 33 themes are unchanged.

## 1. Changes

- **Line numbers** stay enabled by default.
- **Copy all shortcut:** `Ctrl+Shift+A` (`Cmd+Shift+A` on macOS), configurable in the keybindings settings as `edit.copy-all`. Also in the Edit menu and the command palette. The button tooltip shows the active binding.
- **Line endings:** for a CRLF document the copy now uses CRLF, matching what saving writes.
- **Duplicates removed:**
  - reading-mode switch in the statistics popover (top bar, menu and `Ctrl+Alt+R` remain);
  - settings button in the side bar (top bar, menu and `Ctrl+,` remain);
  - the "+" add-folder footer while no folder is open (the "Open Folder" button already offers it);
  - the character count in the status bar while the statistics button is itself showing characters.
- **Theme consistency:** toolbar and status bar use the theme's text colour.

### Shortcut conflict check

`Ctrl+Shift+A` is unused in the Windows, Linux and macOS keybinding tables, and no editor key handler was found for it. `Ctrl+Alt+C` was rejected: on the Brazilian ABNT2 layout it is `AltGr+C`, which types a character. Conflicts with third-party global hotkeys cannot be checked from the application.

### One behavior difference

The old popover switch only toggled reading mode, so unlocking returned to source mode if it was preferred. The **Editing** button now always selects editing. The menu command and `Ctrl+Alt+R` keep the previous toggle behavior.

## 2. Copy integrity

Checked in the built application with a document containing front matter, setext headings, hard breaks with trailing spaces, tabs, mixed list markers, an unaligned table, HTML, a `~~~` fence containing a backtick fence, reference links and footnotes.

| Scenario | Result |
| --- | --- |
| LF and CRLF files: after opening, then reading, source and editing modes | Identical to the file |
| Text typed in source mode, copied immediately | Included |
| Unsaved text typed in the editor, copied by shortcut | Included |
| Shortcut in editing, source and reading modes; Edit menu entry | Copies |
| Rebound to `Ctrl+Alt+K` | New binding works, default no longer does |
| Visual line numbers | Never in the copy |
| File on disk | Untouched |

The scenarios above intercept the clipboard write in the main process. A final check before the commit used the real Windows clipboard, read back with PowerShell: for LF and CRLF documents, the button and the shortcut (with unsaved text) produced byte-identical content. After editing in the rich editor, the copy is the same Markdown that saving would write, which the engine may re-serialize.

## 3. Themes

Contrast of the toolbar icons, mode buttons and status bar was measured in all 33 themes. Before the change, 7 to 8 themes were below 3:1; now only **Ulysses** is (2.5–2.9:1), because its own body text is that light. Themes were not modified. Some other themes remain between 3:1 and 4.5:1 for small text, again matching their body text.

## 4. Display scaling

Forced device scale factors 100%, 125% and 150%, with window sizes corresponding to 1920×1080 and 1366×768 screens: no toolbar overlap, clipped status bar or page overflow. Below about 1180 CSS pixels the toolbar labels collapse to icons with tooltips. This emulates scaling; the Windows display setting itself was not changed.

## 5. Screenshots (`docs/assets/etapa-01b/`)

| File | Shows |
| --- | --- |
| `01-claro.png` | Light theme, editing |
| `02-escuro.png` | Dark theme |
| `03-leitura.png` | Reading mode |
| `04-codigo-fonte.png` | Source mode |
| `05-escala-100.png`, `-125.png`, `-150.png` | Scaling on the 1366×768 size |

## 6. Tests

| Check | Result |
| --- | --- |
| `pnpm run typecheck` | Passed |
| ESLint on changed TS/Vue files | 0 errors; 1 pre-existing warning in `store/editor.ts` |
| Targeted Vitest specs | 37 files, 380 passed, 11 skipped (1 file skipped) |
| Targeted Playwright specs (12 files) | 75 passed, 3 failed on the first run |
| `pnpm run build:unpack` | Passed |

The three E2E failures:

- Two `reading-mode` tests unlocked through the removed switch and expected source mode back. They now use the menu command; the 23 reading-mode tests pass.
- `multi-folder-sidebar` times out waiting for the application to close after `SIGKILL`. It fails identically on the base commit (`cd8e7e6b`), so it is not caused by this work. Its cause was not determined, and the assertions after that step (restore after restart) did not run.

The full unit, Muya, conformance and E2E suites were not run.

## 7. Limitations

- The status bar still names the current mode, which the toolbar also shows; Stage 01 required it in the status bar.
- The unsaved dot beside the file name remains alongside the status-bar save state.
- macOS and Linux were not tested.
- Line-number cost on large documents is recorded as the priority requirement of Stage 02 in `ROADMAP.md`.
