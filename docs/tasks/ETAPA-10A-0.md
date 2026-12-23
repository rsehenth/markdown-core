# Stage 10A.0 — Welcome Board after installation and updates

**Status: approved by the owner and closed on 2026-12-23.** Branch `dev/1.1.0`, created from the public tag `v1.0.0` (`407505b1`). The owner confirmed the Welcome Board behavior after installation, reinstallation and update. The tag, the release and its artifacts are unchanged. Nothing was published.

## Cause

In 1.0.0 the main process enabled the guide only when `preferences.json` did not exist (`firstRun`), through the `welcomePending` preference (default `false`). A profile left by an earlier build therefore never received it.

A profile left by an earlier build has `preferences.json` without a `welcomePending` key, and no `Welcome.md`.

Related defects found by reading the code, fixed by the same change:

- The renderer also suppressed the guide when any open tab had a path, so a restored session (`restoreAll` is the default) could postpone it indefinitely.
- Every window with `welcomePending` could show the guide.

## New behavior (owner decision)

| Situation | Guide | "What's New" step |
| --- | --- | --- |
| First start after installing | yes | no |
| Reinstalling the same version (NSIS) | yes | no |
| First start of a new version | yes | yes |
| Existing profile from 1.0.0 or earlier | yes | yes |
| Portable or ZIP, first run or new version | yes | as above |
| Ordinary start after dismissal | no | - |

- Skip, Finish and Escape dismiss it until the next installation or version. Closing the application with the guide open does not.
- **Help** reopens it. If another window shows it, that window is focused.
- A start that opens a document from Explorer or the command line shows it after the document is loaded (owner adjustment). The document, restored sessions and drafts stay open and unchanged behind the dialog, and typing does not reach them.
- The guide shows the current settings and changes them only on user input. File associations and preferences are not rewritten.

## Implementation

- `main/app/welcomeState.ts` compares the running version and installation id with `<userData>/welcome-state.json`.
- The NSIS installer writes a new GUID into the existing `resources/markdown-core-nsis` marker as the last step of every successful installation or update, after the files and registrations (owner adjustment). A failed or cancelled run records nothing. Copies without an installer have no id and keep the recorded one, so sharing a profile with an installed copy does not re-prompt.
- IPC: `mt::claim-welcome` and `mt::welcome-dismissed`.
- The `welcomePending` preference was removed. Old profiles keep the key, which is ignored.
- Version raised to 1.1.0 in both `package.json` files.
- New strings in every locale; translated in English and Portuguese, English text in the others, following the existing welcome strings.

## Validation

All runs used temporary profiles. No VM was started and the real Registry was not changed.

First round, on Node 26.15.1 (outside the supported range):

| Check | Result |
| --- | --- |
| Unit: `welcome-state`, `windows-file-association`, `locale-validation`, `language-registries`, `recovery-preferences`, `file-associations-registry` | 122 passed |
| E2E `welcome-about-print` | 5 passed |
| E2E `session-recovery-single`, `outline-layout-5833` | 20 passed |
| Installer id snippet compiled alone with `makensis` and run twice in a temporary folder | two different GUIDs |

After the adjustments, on Node.js 24.24.0 and pnpm 10.33.4 (portable runtime, process `PATH` only), only what they changed:

| Check | Result |
| --- | --- |
| Unit: `welcome-state`, `windows-file-association` | 19 passed |
| Typecheck | passed |
| ESLint on the changed files | no errors; one existing upstream warning in `main/app/index.ts` |
| `pnpm run build:unpack` | passed |
| E2E: file passed on the command line on a new and on an existing profile | 2 passed: guide over the loaded document, document and file unchanged, offered again after closing, dismissal kept |

E2E helpers record the guide as dismissed for test profiles.

## Local candidate 1.1.0

Built once from a clean detached checkout of `dec102af` with Node.js 24.24.0, pnpm 10.33.4, Electron 45.8.2, electron-builder 26.18.1, the digest-verified NSIS 1.2.1 and 7-Zip 26.05 tools, a frozen install and `--publish never`. Lockfile SHA-256 `6ca4a33d5b5e1117cdfc82b75dfd846ada725de220d81cdf8ae649ab62033eda`, the same as 1.0.0. No update manifest was created or signed. The executables have no Authenticode signature, as in 1.0.0.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `markdown-core-win-x64-1.1.0-setup.exe` | 153,972,375 | `71225ad59dc096df3453fbb2867bb215dfa4e218d3151f0eb00785a18f653e03` |
| `markdown-core-win-x64-1.1.0-portable.exe` | 131,976,448 | `c4548e4cd769cf444a7ecff700e08899e9ed789b21cc2ce16c92cb62727d5b49` |
| `markdown-core-win-x64-1.1.0.zip` | 193,644,035 | `aa494c05e85807d71c9374422af2e6a6af82f068c4ea17180d24640e68025646` |

The setup and portable payloads match the unpacked build. The ZIP matches it except for the elevation helper, which only the installer distributions carry, and has no installer marker.

A copy of the unpacked build was started five times with a temporary profile and a document argument, with the marker written by the test in place of the installer:

| Start | Result |
| --- | --- |
| First after install | guide over the document |
| Ordinary | no guide |
| New marker id (reinstall) | guide, no "What's New" |
| Recorded version differs (update) | guide with "What's New" |
| Marker removed (no installer), same version | no guide |

The document was unchanged after every start.

### Owner's manual checks

- Run the setup over the installed 1.0.0: guide with "What's New", current settings selected.
- Open the app again: no guide. Run the same setup again: guide without "What's New".
- After a reinstall, double-click a document in Explorer: the document loads and the guide opens over it.
- Portable: run it from an empty folder; it keeps its own profile there.
- ZIP: it uses the installed profile unless a `markdown-core-user-data` folder exists next to `MarkdownCore.exe`.


- The setup, portable executable and ZIP were not run; installation, reinstallation, update and Explorer double-click are the owner's manual checks.
- A failed installation was not simulated; the order of the installer steps is checked by the unit test.
- Multiple windows are covered by the unit test only.
