# Stage 08A — Settings Experience and File Associations

Stage 08A builds on approved local commit `cd38921e` (`security: harden desktop and enforce the release gate`). Final validation ran on Windows x64 with Node.js `24.24.0`, pnpm `10.33.4`, and the lockfile-pinned **Electron `45.8.2`** (`Chromium 156.0.8078.159`, `Node.js 24.24.0`, `ABI 150`).

No commits, pushes, installers, registry modifications, or real clipboard operations were performed.

## 1. Settings UI improvements

Audited the existing settings window (`pages/preference.vue`, `prefComponents/**`, `router/index.ts`, `registry.ts`) and redesigned navigation and layout around the active theme CSS variables (supporting all 33 built-in themes without introducing new UI dependencies):

- **8 structured categories** replacing the previous layout:
  1. **General** (`general`): language, default open mode, window opening, sidebar and navigation.
  2. **Appearance** (`appearance`): theme engine, window appearance/zoom/scrolling, typography and semantic highlighting.
  3. **Editor and Reading** (`editor`): organized with accessible horizontal sub-tabs (`role="tablist"`) so no controls were dropped or duplicated:
     - *Editing*: writing behavior, code blocks, spellchecker.
     - *Markdown*: lists, extensions, compatibility, diagrams (network privacy controls moved cleanly to Privacy and Security).
     - *Files and Encoding*: auto-save, startup/recovery, line endings, encoding, trailing newlines.
     - *Images and Tools*: image insertion/folder/uploader settings, Pandoc integration.
  4. **File Associations** (`fileAssociations`): dedicated management view for all 11 supported extensions.
  5. **Updates** (`updates`): honest Stage 08B placeholder showing installed version, `Not configured` channel status, and `Offline by default` behavior, with no nonfunctional update controls.
  6. **Privacy and Security** (`privacy`): hosts the Stage 07 opt-in controls (`remoteImagesEnabled`, `plantumlOnlineEnabled`, `plantumlServer`) with zero duplication in Markdown, plus a read-only security defaults summary.
  7. **Keyboard Shortcuts** (`keybindings`): existing component aligned to the updated content header and responsive footer.
  8. **About** (`about`): Markdown Core logo, version, Electron/Chromium/Node.js runtime versions from `window.electron.process`, MIT license, repository link, and upstream attribution.
- **Navigation, search, and responsiveness**:
  - Preserved settings search across all preferences and keybindings; `settingLocation.ts` now automatically navigates to the matching `Editor and Reading` sub-tab via `?sub=...&setting=...`.
  - Added Vue Router redirects for legacy category paths (`/preference/files`, `/preference/markdown`, `/preference/images`, `/preference/theme`, `/preference/spellchecker`).
  - Sidebar width `240px` with a `1px` border-right on desktop, collapsing to a full-width top header with horizontally scrollable category navigation at `<= 720px`.
  - Visible `:focus-visible` outlines, crisp section dividers, readable `760px` content measure, and `@media (prefers-reduced-motion: reduce)` handling.

## 2. Screenshots of the redesigned settings

Captured from the isolated Electron smoke run (disposable `--user-data-dir`, synthetic Unicode/space-containing files, PT-BR auto-detected locale, dark theme):

- [General](../assets/stage08a/settings-general.png)
- [Editor and Reading (sub-tabs)](../assets/stage08a/settings-editor.png)
- [File Associations (desktop)](../assets/stage08a/settings-file-associations.png)
- [File Associations (narrow responsive, 620px)](../assets/stage08a/settings-responsive-narrow.png)
- [Updates](../assets/stage08a/settings-updates.png)
- [Privacy and Security](../assets/stage08a/settings-privacy.png)
- [About](../assets/stage08a/settings-about.png)
- [INI configuration opened without Muya](../assets/stage08a/plain-config-editor.png)

## 3. Supported document formats

Centralized in `packages/desktop/src/common/filesystem/fileFormats.ts` (pure, zero Node/Electron imports) and re-exported by `packages/desktop/src/common/filesystem/paths.ts`:

- **Primary association extension**: `.md`
- **Optional Markdown association extensions**: `.markdown`, `.mdown`, `.mkd`, `.mkdn`
- **Plain-text extensions**: `.txt`, `.text`, `.log`
- **Configuration extensions**: `.ini`, `.cfg`, `.conf`
- **Legacy Markdown extensions preserved for opening/searching** (excluded from the 11-extension association catalog): `.mdwn`, `.mdtxt`, `.mdtext`, `.mdx`.

### Format behavior

- **Markdown**: continues using Muya WYSIWYG, CodeMirror `markdown-math` source mode, and reading mode.
- **Plain text (`.txt`, `.text`, `.log`)**: bypasses Muya completely; opens directly in CodeMirror with `mode: null` (pure plain text), disables auto-closing brackets/tags, hides the WYSIWYG `Edit` mode button, and displays the localized format label (`Plain Text` / `Log`) in the status bar.
- **Configuration (`.ini`, `.cfg`, `.conf`)**: bypasses Muya completely; runs a bounded, conservative heuristic (`detectConfigSyntaxMode`, first 16 KiB / 256 lines). Reliable INI/key-value content uses CodeMirror's built-in `properties` mode (`text/x-properties`). Ambiguous content (brace-delimited blocks such as nginx configs, XML-like tags, or prose with low key-value density) falls back to `mode: null` (plain text).
- **Performance**: `editorWithTabs/index.vue` lazily mounts Muya only once a Markdown tab is opened (`hasMountedMarkdownEditor`), so opening plain-text or configuration files never instantiates or parses through Muya. Already-mounted Muya instances guard `handleFileChange` and `flushActiveEditor` against non-Markdown tabs.

## 4. File-association architecture

- **Persisted preference**: `fileAssociations: FileAssociationExtension[]` in `shared/types/preferences.ts`, `shared/preferences/schema.json` (enum-validated against the exact 11 extensions), and `static/preference.json` (default `["md"]`).
- **Windows registry adapter** (`packages/desktop/src/main/fileAssociations/windowsRegistry.ts`):
  - Unique per-user ProgIds under `HKCU\Software\Classes`:
    - `MarkdownCore.Document` (`.md`, `.markdown`, `.mdown`, `.mkd`, `.mkdn`)
    - `MarkdownCore.PlainText` (`.txt`, `.text`, `.log`)
    - `MarkdownCore.Config` (`.ini`, `.cfg`, `.conf`)
  - Registers via `OpenWithProgids`, `HKCU\Software\Classes\Applications\MarkdownCore.exe`, `HKCU\Software\MarkdownCore\Capabilities\FileAssociations`, and `HKCU\Software\RegisteredApplications` using `execFile('reg.exe', [...args], { windowsHide: true })` (no shell command string interpolation).
  - Double-quotes every open command (`"<exePath>" "%1"`).
  - **Never writes to `UserChoice`** (guarded inside the runner itself).
  - Distinguishes **registered handler** (`OpenWithProgids` + `shell\open\command`) from **actual OS default app** (read-only `UserChoice\ProgId` check: `default` / `other` / `none` / `unknown`).
  - Parallelizes registry queries when packaged and returns immediately without calling `reg.exe` when unpackaged (`!app.isPackaged && !runner`) so development builds never touch or stall on the system registry.
- **Typed IPC** (`packages/desktop/src/main/ipc/fileAssociations.ts`, `shared/types/ipc.ts`):
  - `mt::file-associations::get-status`
  - `mt::file-associations::register` (strict allowlist validation; refused in unpackaged or non-Windows environments)
  - `mt::file-associations::open-system-settings` (strictly opens hardcoded `ms-settings:defaultapps` on Windows; renderer cannot pass arbitrary URLs)

## 5. Installer selection behavior

Updated `packages/desktop/build/windows/installer.nsh` and `packages/desktop/electron-builder.yml`:

- Custom `nsDialogs` page (`FileAssocPage`) inserted via `customPageAfterChangeDir` displaying all 11 extensions individually.
- Default selection: `.md` checked (`1`), all 10 other extensions unchecked (`0`). Users can deselect `.md`, toggle individual extensions, click **Select All**, or click **Deselect All**.
- Moved top-level `fileAssociations` under `mac:` in `electron-builder.yml` (keeping existing `linux.fileAssociations`) so `electron-builder` does not unconditionally force-register unselected extensions on Windows behind the custom NSIS page.
- Writes only per-user/shell-context ProgIds, `OpenWithProgids`, `Applications\MarkdownCore.exe`, `Capabilities`, and `RegisteredApplications` — never `UserChoice`.
- On real uninstall (`${ifNot} ${isUpdated}`), removes only Markdown Core's own values/keys and never deletes extension keys wholesale or other editors' entries. Preserves registrations during updates.

Full Windows installer execution and OS-level association verification remain scheduled for Stage 08C.

## 6. Document integrity validation

- `packages/desktop/src/main/filesystem/encoding.ts`:
  - Added 4-byte UTF-32 BE/LE BOM detection before 2-byte UTF-16 LE BOM detection.
  - Added `isLikelyBinaryBuffer()` to detect NUL bytes without a UTF-16/UTF-32 BOM.
- `packages/desktop/src/main/filesystem/markdown.ts`:
  - Rejects binary buffers with `BinaryFileError` instead of silently decoding or corrupting them.
  - Throws typed `UnsupportedEncodingError` when `iconv-lite` lacks support for a detected encoding.
  - Added `isLosslessDecode()` verification so incompatible encodings that cannot round-trip cleanly reject opening with `IncompatibleEncodingError` instead of silently substituting `U+FFFD`.
  - Added `detectMixedLineEndings()` and `fileHasMixedLineEndings()`.
  - Defaults `trimTrailingNewline` auto-detection to `3` (preserve verbatim) for plain-text and configuration files.
- `packages/desktop/src/main/applicationState/sessionHost.ts`:
  - Checks existing target files on disk before writing in `saveDocument`. When mixed LF/CRLF endings are detected, prompts the user with a localized confirmation dialog (`Save and normalize to <EOL>` / `Cancel`, default `Cancel`) before modifying the file on disk.
- `packages/desktop/src/renderer/src/components/editorWithTabs/sourceCode.vue`:
  - Subscribes to `flush-active-editor` so Save and **Copy All** flush the active CodeMirror buffer even when Muya is never mounted, preserving LF/CRLF via existing `copyDocumentMarkdown`.
- `packages/desktop/src/main/menu/actions/file.ts` & `packages/desktop/src/preload/index.ts`:
  - Synchronized supported extensions (including `.log`, `.ini`, `.cfg`, `.conf`) and added categorized open-dialog filters.
  - `hasMarkdownExtension` uses strict extension extraction (stripping trailing dots/spaces) to avoid suffix false positives while keeping executable extensions (`.exe`, `.bat`, `.ps1`, etc.) strictly rejected.

## 7. Follow-up technical corrections (pre-commit review)

1. **Runtime alignment & native module validation (`Electron 45.8.2`)**:
   - Diagnosed that `node_modules/electron` was still on `45.0.0` while `package.json` and `pnpm-lock.yaml` pinned `45.8.2`.
   - Ran the official setup flow (`pnpm install --frozen-lockfile --ignore-scripts` followed by `pnpm tsx scripts/postinstall.ts`) under Node.js `24.24.0`, preserving all Stage 07B lockfile and checksum protections.
   - `postinstall.ts` downloaded the checksummed Electron `45.8.2` binary, applied `native-keymap@3.3.9`, rebuilt `ced`, `keytar`, and `native-keymap`, minified all 14 locales (916 keys), and emitted `@muyajs/core` typings.
   - Confirmed inside Electron `45.8.2` (`ELECTRON_RUN_AS_NODE=1`): `electron: "45.8.2"`, `chrome: "156.0.8078.159"`, `node: "24.24.0"`, `modules: "150"`, with `ced`, `keytar`, and `native-keymap` all loading cleanly.
2. **No silent mixed-EOL or incompatible-encoding normalization**:
   - Incompatible encodings now fail on open with `IncompatibleEncodingError` (round-trip check via `isLosslessDecode`).
   - Mixed LF/CRLF files now prompt via `dialog.showMessageBox` (`dialog.mixedLineEndingsTitle`, `dialog.mixedLineEndingsMessage`, `dialog.saveAndNormalize`) before saving, with `Cancel` as default.
3. **Installer-to-app extension sync**:
   - `packages/desktop/build/windows/installer.nsh` now writes the exact selected extension list to `HKCU\Software\MarkdownCore\Capabilities\ConfiguredExtensions` (default: `"md"`, empty `""` if all unchecked including `.md`) and deletes `Capabilities` cleanly on real uninstall.
   - `windowsRegistry.ts` exports `parseConfiguredExtensions()` and `resolveEffectiveFileAssociations()`, and `FileAssociationsSnapshot` exposes `installerSelection` and `hasExplicitPreference` (via `PreferenceFile.hasExplicitKey()`). Fresh profiles inherit the exact installer selection, while explicit in-app preferences always take precedence.

## 8. Relevant test results

All runs used Node.js `24.24.0`, Electron `45.8.2`, and isolated temp profiles/directories:

| Check | Scope | Result |
| --- | --- | --- |
| Official setup + native check | `pnpm install --frozen-lockfile --ignore-scripts`, `pnpm tsx scripts/postinstall.ts`, native addon load | **Passed**: Electron `45.8.2` / Chromium `156.0.8078.159` / Node `24.24.0` / ABI `150`; `ced`, `keytar`, `native-keymap` loaded |
| `vue-tsc --noEmit -p tsconfig.json` | Desktop TypeScript strict check | **Passed** (0 errors) |
| Targeted Vitest (4 touched specs, 97 tests) | `windows-file-association` (9), `file-associations-registry` (4), `locale-validation` (76), `file-formats-and-integrity` (8) | **Passed** (97/97) |
| `pnpm run build:unpack` | Locale validation/minification (14 locales, 916 keys) + `electron-vite` (`vite v8.3.7`) | **Passed** |
| Single representative Electron `45.8.2` smoke | Open/switch/edit/dirty/save across `note.md`, `plain.txt`, `app.ini` (UTF-8 BOM + CRLF), `service.cfg`, `ambiguous.conf` in Unicode/space path; Settings → File Associations | **Passed**: all 5 formats switched cleanly (Muya visible only on `.md`, CodeMirror active on the other 4), dirty state toggled on edit and cleared on save, edits written, BOM and LF/CRLF preserved, 11 extensions with `.md` checked and unpackaged notice shown |

Earlier Stage 08A checks that were not re-run (already approved and unaffected): `document-actions`, `markdown-save-encoding`, `encoding`, `cli-parser`, `cli-missing-file`, `preference-schema-search`, and scoped ESLint.

### What was not tested

- Executing the packaged NSIS installer (`makensis` / setup / upgrade / uninstall) — deferred to Stage 08C per plan.
- Writing to the real Windows registry or changing real default apps — prohibited without explicit owner authorization.
- Real clipboard read/write operations — prohibited without explicit owner authorization.
- Full unit/Muya/conformance/E2E suites — excluded per `AGENTS.md` scope-aware testing policy.
- Light-mode and Ulysses visual screenshot sweeps beyond dark mode in this pass.

## 9. Performance impact

- **Plain-text / config open path**: skips mounting and initializing Muya completely when opening `.txt`, `.text`, `.log`, `.ini`, `.cfg`, or `.conf` files directly.
- **Unpackaged Settings open path**: `queryFileAssociations()` returns immediately without spawning 33 `reg.exe` subprocesses; packaged queries run in parallel via `Promise.all`.
- **Bundle & dependencies**: zero new dependencies added; `renderer` chunk growth is limited to the 4 compact settings views and shared format helper.
- No formal benchmark run was performed in Stage 08A.

## 10. Remaining limitations

- **Stage 08C validation**: NSIS installer page rendering, real per-user registration/unregistration, `ConfiguredExtensions` round-trip in a real install, Windows 10/11 Default Apps flow, upgrade preservation, and the native mixed-EOL normalization confirmation dialog (`dialog.mixedLineEndingsTitle`) must be exercised in an isolated VM/profile.
- **Stage 08B updates**: the Updates category intentionally displays read-only status only; automatic updates, metadata verification, and signing belong to Stage 08B.
- **Generic `pt` locale**: all new strings are translated into Brazilian Portuguese inside `pt.json` and EN-US inside `en.json` (with parity fallback keys in the remaining 12 locales); full PT-BR review across legacy strings belongs to Stage 08C.
- **Long path / UNC policy**: Stage 07 security rules intentionally block UNC paths (`\\server\share`) in `isLocalAbsolutePath`; standard Windows long paths (`LongPathsEnabled`) remain supported.
- **Mixed line endings in plain-text files**: CodeMirror and Muya normalize line separators to `\n` internally; users are now explicitly prompted before a save normalizes a mixed-EOL file on disk.

## Approval

**Technically approved by the owner.** Integrated in commit `feat: redesign settings and add optional file associations`. Real installer validation, OS-level file-association verification, and interactive mixed-EOL normalization dialog testing remain assigned to Stage 08C.
