# Stage 08D — First-run experience, project identity and usability

**Status: awaiting owner approval.** Base commit: `e572890b5a85aac2c935d3df19e30ad938094f7c` (1.0.0 candidate). No commit, push, tag, release, signature or manifest was produced. Previous candidates under `dist/` were not modified.

## Delivered

- **Welcome guide.** Six steps (Welcome, Appearance, Editor and reading, File associations, Quick guide, Done) in a centered, responsive dialog. It opens on a profile without `preferences.json`, can be skipped, does not return at later launches and can be reopened from **Help**. When the first launch opens a document (for example from Explorer), the guide waits for a later launch. It is loaded only when needed and adds no process or window.
- **Settings in the guide** reuse the existing theme, code theme, editor and file-association features. Code-block line numbers and source-mode line numbers are labeled separately; no line numbering was added to the visual editor. Associations change only on an explicit action, and `UserChoice` is never written.
- **Welcome document.** On the very first start without a file, `Welcome.md` is written to the profile and opened behind the guide: tables, colored code blocks, a log block, lists, math and an alert. It is in English for every interface language (owner decision). Because it is a saved file, closing it untouched asks nothing. The guide can open the same content again as an unsaved tab.
- **About.** The Help dialog and Settings share one component: version from the application metadata, Lucas Sehnem as owner and developer of Markdown Core, GitHub and repository links and the MIT license link. The dialog is centered, focuses **Close** and closes with `Esc`.
- **Toolbar print button** beside Save, using the existing print flow and the system print dialog.
- **Window icon.** On Windows the editor and Settings windows set the Markdown Core icon, so unpackaged runs no longer show the Electron icon. The packaged executable already embedded it.
- **Artwork.** One original inline SVG (`welcomeArt.vue`); its animation is disabled with reduced motion. No new dependency and no external asset.

## Owner decisions

- On-screen upstream attribution was removed from both About presentations at the owner's request during this stage, superseding the original requirement for an attribution section. The MIT notices still ship with the application as `resources/licenses/Markdown-Core.txt` and `resources/licenses/THIRD_PARTY_NOTICES.md`, and remain in `LICENSE`, `README.md` and `THIRD_PARTY_NOTICES.md`.
- `Ctrl+P` was not changed. On Windows and Linux it opens Quick Open; Print has no default shortcut.

## Defects found and fixed

- Language detection on a new profile wrote every preference, including the default `fileAssociations: ["md"]`, which hid the selection made in the installer. The key is now written only after it has been chosen. Profiles already written by an earlier build cannot be told apart and keep their stored value.
- Printing or exporting from a plain-text or configuration tab used the hidden Muya content of another document. Those tabs now print their own live text, escaped.

## Design input

The installed Impeccable skill and MengTo's `no-ai-design-slop` guidance were used, with the existing visual system as the authority. Sculpta is not installed in this environment.

## Validation

Node.js 24.24.0. Isolated temporary profiles; no virtual machine, no real Registry change, no clipboard access, and no physical printing (`webContents.print` was replaced in the test process).

| Check | Result |
| --- | --- |
| Typecheck | Passed |
| Locale validation (14 locales) | Passed |
| ESLint on changed files | No errors; one existing non-null assertion warning |
| Targeted unit specs | Passed, including the four repaired specs below (16 tests) |
| `test/e2e/welcome-about-print.spec.ts` | 4 passed: first run and welcome document, persistence, reopening, narrow window, first start with a file, window icon, both About screens, printing of unsaved Markdown and of a `.txt` file |
| Other E2E (`export-pdf`, `i18n-shell`, `launch`) | Passed |
| `preferences-window`, `issue-4997-icon-button-names` | 29 passed after the repair below |
| Packaged preview, one start with a temporary profile | Window opened on `Welcome.md`, guide pending, no error in the log |

Four unit specs and six Preferences E2E cases already failed on the base commit: they still used the internal IPC path and the navigation from before earlier stages. A separate owner-started session updated those six spec files only, with no product code change. Its unit result was rerun here; the E2E result is the one it reported.

Screenshots for visual review are in [docs/assets/etapa-08d/](../assets/etapa-08d/). The unsigned preview was an unpacked build.

## Not verified

- Association registration and status from the guide in a packaged, installed application.
- Portable profile, installer upgrade and launch from Explorer in a packaged application.
- The taskbar icon on the owner's desktop; only the loading of the icon file was checked.
- When the first start opens a document, `Welcome.md` is not created later, so that it never replaces a restored session.
- A physical print, the content of the system print dialog, screen readers and Windows 10.
- Memory use; it belongs to Stage 08E.

## Known limits

- The Editor and Reading sub-tab labels (Editing, Files and Encoding, Images and Tools) are in English in the twelve locales other than English and Portuguese. This predates the stage and is not fixed.
- The twelve locales other than English and Portuguese use English for the new strings.
- Definitive installers, manifest and signature follow the approval of Stages 08D and 08E.
