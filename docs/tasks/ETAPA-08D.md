# Stage 08D — First-run experience, project identity and usability

**Status: approved by the owner and closed on 2026-12-22.** Base commit: `e572890b5a85aac2c935d3df19e30ad938094f7c` (previous 1.0.0 candidate). The definitive candidate below is built from local commit `1b53d9ca8bd2c7222da40e8d2c6e350f795b541b`; the owner signed its manifest and the signature was verified. No push, tag or release was made. Earlier candidates under `dist/` were not modified.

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
- Dependency advisories were not audited again; the lockfile is unchanged since Stage 08C.
- The definitive packages were inspected and compared, but not installed, and no virtual machine was started.

## Known limits

- The twelve locales other than English and Portuguese use English for the strings added in this stage.

## Closure

The owner approved the stage and the earlier test repairs, and waived Stage 08E: the observed 180-190 MB is satisfactory for the Electron architecture. No optimization or migration work was done.

- The three Editor and Reading tab labels are now translated in the twelve affected locales; English and Portuguese are unchanged. Locale parity passed (14 locales, 1012 keys; 76 locale tests).
- Typecheck passed. ESLint on the files changed since the base commit found one indentation error in the welcome guide spec, which earlier validation had missed; it is fixed. One existing non-null assertion warning remains. Git hooks are not installed in this worktree.
- Features, test repairs, the indentation fix and the translations are separate local commits.

### Memory regression check

Previous signed candidate against the definitive build, both packaged, with temporary profiles. Private working set summed over four processes, 20 seconds after launch, median of three runs.

| Case | Previous | Definitive |
| --- | ---: | ---: |
| Existing profile, small document | 182.5 MB | 181.5 MB |
| First run (blank document before; guide and `Welcome.md` now) | 173.3 MB | 202.6 MB |
| Existing profile, `Welcome.md` content, no guide | - | 197.6 MB |

No regression for an existing profile. On the first run the increase comes mostly from rendering the demonstration document; the guide adds about 5 MB, within the spread between runs (191-214 MB across the last two cases).

## Definitive 1.0.0 candidate

Built once from a clean detached checkout with Node.js 24.24.0, pnpm 10.33.4, Electron 45.8.2, electron-builder 26.18.1, the checksum-verified NSIS 1.2.1 and 7-Zip 26.05 tools, and `--publish never`. Lockfile SHA-256: `6ca4a33d5b5e1117cdfc82b75dfd846ada725de220d81cdf8ae649ab62033eda`.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `markdown-core-win-x64-1.0.0-setup.exe` | 153,970,530 | `16bdd6fd00e51c921fc2124b89aff5b362718049565390eef4c543e5e8c8eec1` |
| `markdown-core-win-x64-1.0.0-portable.exe` | 131,976,428 | `dcae2a0d7a71b081ec6ebeb9be50248b816875ea6fc7a39c0a48df921a367fd1` |
| `markdown-core-win-x64-1.0.0.zip` | 193,641,298 | `169848a12193dcd5e35d3a6b66cb38693f29137a77851df873bb5845d681a54c` |
| `markdown-core-update.json` | 1,103 | `d7990324f86cae6481ca7f085c168beb5a58a606051dbe12e955faba8eddda4d` |
| `markdown-core-update.json.sig` | 64 | `e79c800d86bdba5443238b34b77a10972c2a21cbe49ed556803ddc189606bb23` |

Verification: the ZIP test passed; the setup, portable and ZIP payloads match the unpacked build in 113 files each; 18,941 ASAR file hashes (55 unpacked) and the executable's ASAR header record match; the fuse settings are as required; the embedded public key matches the approved fingerprint `e87b5a31359e7ff11950aa95f4a962cfda44250a47ec1386815606e10ea73059`; the MIT license and third-party notices ship under `resources/licenses`; Authenticode is `NotSigned`, as intended; `--version` reports 1.0.0. The owner signed the manifest in a local console. `update-release.ts verify` accepted the detached signature against the approved public key and rechecked the size and SHA-256 of all three artifacts. Stage 09 needs separate owner authorization.

ASAR SHA-256: `55252e75be4e7e90af6207713623b1ee05d3dc787deed636d3200392b9755f4c`.
