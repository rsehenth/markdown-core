# Markdown Core — Technical Architecture

This document records the architecture confirmed in the upstream MarkText `v0.24.0` base (tag commit `d6c5db07b1943e1a0ffcd03b3b0cbfc497642b83`) and the changes applied to Markdown Core. Stage-specific evidence is recorded in `docs/tasks/`.

## 1. Monorepo structure

pnpm workspace (`pnpm-workspace.yaml`), single `pnpm-lock.yaml`, Node `24.24.0` LTS validated (supported ranges `^22.12.0 || ^24.0.0`; Node 26 excluded), `packageManager: pnpm@10.33.4`.

| Path                     | Purpose                                                                     |
| ------------------------ | --------------------------------------------------------------------------- |
| `packages/desktop`       | Electron + Vue 3 application (`markdown-core` after Stage 00)               |
| `packages/muya`          | `@muyajs/core` TypeScript editor engine, own ESLint/stylelint/madge/Vitest  |
| `packages/muya/examples` | Vite demo workspace (`muya-examples`)                                       |
| `packages/muya/e2e`      | Playwright browser E2E (`muya-e2e`)                                         |
| `packages/website`       | Next.js 15 documentation website (upstream docs; not part of desktop build) |
| `scripts`                | postinstall, minify-locales, license generation/validation                  |
| `docs`                   | Markdown Core documentation (plus upstream `docs/assets`, `docs/i18n`)      |

Root `package.json` orchestrates desktop scripts via `pnpm --filter markdown-core`. Electron packaging is configured in `packages/desktop/electron-builder.yml`; output goes to repository-root `dist/`.

## 2. Desktop stack

- Electron `45.8.2`
- TypeScript `6.0.3` (strict)
- Vue `3.5.44`, Pinia `4.1.0`, Vue Router `5.4.0`, Element Plus `2.14.7`
- electron-vite `6.0.0` (Vite `8.3.5`), electron-builder `26.18.1`
- Vitest `5.0.5`, Playwright `1.64.1`
- pnpm `10.33.4`
- Main and preload compile to CommonJS; renderer is ESM only.

## 3. Process architecture

### Main process (`packages/desktop/src/main`)

- Entry: `index.ts` → `globalSetting.ts` sets static path and locale directory → CLI parsing (`cli/parser.ts`) → `AppEnvironment` and `AppPaths` → `Accessor` wires preferences, data center, commands, keybindings, menu, window manager and session host.
- Windows: `windows/base.ts`, `windows/editor.ts`, `windows/setting.ts`; preload path `../preload/index.js`.
- Dev URL comes from `ELECTRON_RENDERER_URL`; packaged windows load `file://.../renderer/index.html`.
- Native capabilities: filesystem (`filesystem/`), chokidar watcher, ripgrep search, keytar secret storage, spellchecker (`native-keymap` optional), Pandoc integration (`utils/pandoc.ts`), shell/dialog/clipboard IPC.

### Preload (`packages/desktop/src/preload/index.ts`)

- Sandboxed preload: only `electron` and small path helpers are available; exposes `window.electron`, `window.fileUtils`, `window.i18nUtils`, etc. through `contextBridge`.
- Typed IPC wrapper over `@shared/types/ipc`.
- Sync boot handshake (`mt::boot-info`) provides versions, paths, updater availability and markdown extensions.

### Renderer (`packages/desktop/src/renderer`)

- Vue 3 SPA with Pinia stores (`store/editor.ts`, `preferences.ts`, `layout.ts`, …).
- Pages: `pages/app.vue` (editor window), `pages/preference.vue` (settings).
- Hosts Muya (WYSIWYG) and CodeMirror (source-code mode), side bar, tabs, command palette, export dialog, about dialog, notifications.

## 4. Muya engine (`packages/muya`, `@muyajs/core`)

- Entry `src/muya.ts` exports `Muya`; UI plugins registered via `Muya.use`, `muya.init()` creates the editing tree.
- Document model: `JSONState` + `ot-json1` / `ot-text-unicode` transactions; `state/markdownToState.ts` (marked) and `state/stateToMarkdown.ts`; `markdownToHtml.ts` + `htmlToMarkdown.ts` (turndown + joplin plugin).
- Block tree: `TreeNode → Parent → (Content | Format)`; blocks under `src/block/{commonMark,gfm,extra,content}` registered in `src/block/index.ts`.
- Inline engine: custom lexer/rules, renderer via snabbdom, KaTeX, Prism, Mermaid, Vega/Vega-Lite, PlantUML.
- Markdown features: CommonMark 0.31 + GFM 0.29-gfm conformance suites; front matter, math (KaTeX), diagrams, footnotes, GitHub alerts (opt-in), inline diff (opt-in), highlight syntax, Pandoc-style math extensions.
- Sanitization: DOMPurify with separate preview/export configurations.

## 5. Code blocks, highlighting and language detection

- Code blocks are `packages/muya/src/block/commonMark/codeBlock` + `code.ts` + `content/codeBlockContent`.
- Syntax highlighting uses **PrismJS** (`packages/muya/src/utils/prism`), with grammars loaded lazily on demand (`prism-${lang}.js` dynamic imports) and alias resolution. `loadedLanguages` starts with markup/css/clike/javascript; LaTeX/YAML loaded at startup.
- Language selection: info string first word; UI language input uses Fuse.js search over Prism languages; unknown languages render as plain text.
- Automatic language detection for unlabeled fences was added in Stage 02 (`utils/languageDetection`, visible-only and cached; see `docs/tasks/ETAPA-02.md`). `ced` and `autoGuessEncoding` detect file character encoding only.
- **Line numbers in code blocks**: `codeBlockLineNumbers` (enabled by default since Stage 01, persisted in `preferences.json`). Gutter is built by `utils/codeBlockLineNumbers.ts`, attached in `code.ts`/`codeBlock/index.ts`.
- Since Stage 02B, Prism highlighting of a code block is deferred until the block first comes within 800 px of the viewport (`utils/visibilityGate.ts`, one shared `IntersectionObserver` per Muya instance); offscreen blocks render as plain text with line numbers. Without layout support (tests) highlighting runs immediately. Since Stage 06 the shared observers also set `scrollMargin`, because `rootMargin` does not reach into the editor's nested scroll container.
- Since Stage 05, reading mode colors explicit status words and log levels. `utils/semanticStatus.ts` classifies rendered text and `editor/semanticHighlights.ts` paints it with the CSS Custom Highlight API, reusing the visibility gate, so the document DOM is not modified. Code blocks with a declared or detected language stay with Prism. Controlled by `semanticHighlighting`; see `docs/tasks/ETAPA-05.md`.
- Since Stage 06, plain-text and log blocks with 1,000 or more line breaks render in 200-line chunks (`utils/logChunks.ts`). Each chunk is highlighted near the viewport and returns to plain text outside it, unless it holds an end of the selection; the full text stays in the DOM. See `docs/tasks/ETAPA-06.md`.
- Inline rendering must not read layout: a mode switch repaints every block, so one measurement per block is quadratic on large tables.
- **Copy per code block** exists: `.mu-code-copy` button rendered per code block; copies raw code via Muya clipboard (`CopyType.COPY_CODE_CONTENT`) or `clipboardWriteText`, with success/failure feedback and accessible labels. Hidden for empty blocks and non-code-block reuse (frontmatter/math/diagrams).
- Wrapping and code typography preferences: `wrapCodeBlocks`, `codeFontFamily`, `codeFontSize`.

## 6. CodeMirror (source-code mode)

- CodeMirror 5 (`codemirror@^5.65.21`) is used only for the source-code mode (`renderer/src/components/editorWithTabs/sourceCode.vue`, `renderer/src/codeMirror/`).
- Modes are loaded on demand (`loadmode.ts`, `modes.ts`), with markdown + math multiplex/overlay (`markdownMathMode.ts`, `mltiplexMode.ts`, `overlayMode.ts`).
- Line numbers controlled by `sourceCodeLineNumbers` (default `true`); theme `railscasts.css` plus one-dark/railscasts theme handling.
- Auto-close brackets/tags, active-line, custom keybindings.
- CodeMirror's own scroller (`.source-code .CodeMirror-scroll`) scrolls the source view, so only the visible lines exist in the DOM. Heights of lines never drawn are estimates, so a position that depends on a line must go through `settleSourceScroll` (`util/readingAnchor.ts`), which draws the lines around the target and asks again until it stops moving. Changes to wrapping, layout or fonts keep the first visible line in place (`keepTopLine` in `sourceCode.vue`). Do not restore `viewportMargin: Infinity`; it draws every line. See the [post-1.2.0 audit](tasks/AUDIT-POST-1.2.0.md).
- Block `start` hooks of the Muya `marked` extensions must stay inside the current paragraph (`paragraphScope.ts`). `marked` passes them the rest of the document for every paragraph, so an unbounded search is quadratic.

## 7. Reading, editing and source-code modes

- Editing mode: Muya WYSIWYG editor.
- Source-code mode: CodeMirror editor; toggled via `view.source-code-mode` / view entry `sourceCode`; disabled for read-only documents.
- Reading mode: read-only document state (`defaultOpenMode: 'edit' | 'read'`), `renderer/src/components/editorWithTabs/tabs.vue`, main `menu/readingMode.ts` disables editing menu items while active, reading-mode context menu actions.
- Focus and typewriter modes also exist.

## 8. Copy functionality

- Native Edit → Copy (role `copy`) and context-menu copy.
- Copy as Rich (`copyAsRich`) and Copy as HTML (`copyAsHtml`).
- Copy per code block (see section 5).
- **Missing**: dedicated action/button to copy the entire document as Markdown. `muya.getMarkdown()` exists and can be reused for Stage 01.

## 9. Themes, skins and code colors

- 33 selectable themes (10 light + 23 dark) listed in main menu `menu/templates/theme.ts`: 32 CSS theme files in `renderer/src/assets/themes/*.theme.css` plus the built-in light default, mapped in `renderer/src/util/themeColor.ts`.
- Each non-default theme pairs a UI theme CSS with a Prism theme CSS (`assets/themes/prismjs/*.theme.css`, 31 files; `material-dark` reuses `dark` Prism colors); `themeColor.ts` concatenates both.
- `followSystemTheme`, `lightModeTheme`, `darkModeTheme` preferences supported.
- `customCss` preference injects arbitrary CSS into `<style id="custom-styles">` (`util/theme.ts`, `pages/app.vue`), which can override code colors today.
- Since Stage 04, `documentTheme`, `codeTheme` and `accentColor` preferences (empty = linked to `theme`) are composed by `util/themeCompose.ts`: theme rules are split into variables, chrome, document and code layers; an independent document palette is scoped to `.document-body` and an independent code palette to the code containers. A linked theme is injected as before, followed by one comment-color rule.

## 10. Internationalization

- Renderer uses `vue-i18n` with English bundled eagerly and other locales lazily loaded via preload IPC (`renderer/src/i18n/index.ts`).
- Main process uses `common/i18n.ts` reading locale JSON from `static/locales` (minified in packaged builds), with English fallback.
- Supported locales: `en`, `zh-CN`, `zh-TW`, `es`, `fr`, `de`, `it`, `ja`, `ko`, `nl`, `pl`, `pt`, `tr`, `ru`.
- **Portuguese is generic `pt` (`pt.json`)**, with no separate `pt-BR` locale; system locales such as `pt-PT` and `pt-BR` map to `pt`. English is `en`. Muya also carries its own locales under `packages/muya/src/locales`.
- Locale validation unit test enforces key parity, placeholders, technical terms and non-empty values.

## 11. Export (HTML, PDF, Pandoc)

- Styled HTML: `renderer/src/util/exportHtml.ts` wraps Muya `MarkdownToHtml` with TOC, header/footer page table, print optimization, export CSS, DOMPurify sanitization.
- PDF/print: main process `menu/actions/file.ts` uses Electron print/PDF flow and export dialog preferences (`components/exportSettings`, `util/pdf.ts`).
- Export settings: page size/orientation/margins, themes (academic/default/liber), font override, header/footer.
- Pandoc conversions via `utils/pandoc.ts` (docx, odt, rtf, epub, latex, rst, org, mediawiki, textile), with media mirroring logic.

## 12. Persistence and profile paths

All application data is derived from `AppPaths` (`main/app/paths.ts` → `common/envPaths.ts`):

- `preferences.json`: validated against `shared/preferences/schema.json`, defaults merged from `static/preference.json`; atomic write via `write-file-atomic`.
- `state/application-state.json`: application/session metadata (windows, tabs, layout, recovery metadata).
- `recovery/<windowId>/<documentId>.json`: unsaved document recovery.
- `dataCenter.json`: image folders, web/cloud image lists, uploader settings (keytar service name for secrets).
- `keybindings.json`, `recently-used-documents.json`.
- `logs/<YYYY><M>/main.log` and `renderer-<id>.log` (electron-log).
- `images/`, `screenshot/`.
- Chromium profile files (Cache, Code Cache, Local Storage, Session Storage, Cookies, GPUCache, etc.) live in the Electron `userData` directory.

Stage 00 sets the default user data path to `<appData>/Markdown Core`, `--user-data-dir` overrides it, dev mode forces `<appData>/markdown-core-dev`, and portable mode (not on macOS) uses a `markdown-core-user-data` folder next to the app resources. The upstream MarkText profile (`%APPDATA%\marktext`) is never used. On Linux, Electron's `appData` maps to `$XDG_CONFIG_HOME` (or `~/.config`), so the profile is `$XDG_CONFIG_HOME/Markdown Core`; the DEB installs program files under `/opt/Markdown Core` and stores no user data there.

## 13. Electron security, IPC and offline resources

- BrowserWindows use context isolation, sandboxing and disabled Node integration. Production uses `webSecurity: true`. Development retains its file-image compatibility exception while loading the local Vite entry. Only builds using the packaged renderer entry are release candidates.
- The renderer entry and IPC validation share the same expected URL. Main accepts application IPC from the top frame of a BrowserWindow at that exact entry. Preload strips native events, limits generic calls to application channels, and preserves typed renderer payloads. Internal events run on a main-only event bus.
- The default session denies permission requests, permission checks and device grants. BrowserWindow handlers deny webviews, new windows, renderer navigation and redirects. The renderer CSP blocks frames, objects, forms and document-controlled base URLs.
- Renderer network policy blocks unsolicited requests. The Markdown preferences offer separate opt-ins for HTTPS remote images and pasted-link titles, and for sending diagram source to the configured PlantUML server. PlantUML permits plain HTTP only on loopback and ships no Java runtime. A custom port or endpoint must match the saved configuration.
- Document resources use canonical paths within file directories, project roots and the configured image folder. A native image picker can authorize one additional image. Local Markdown and selected passive attachment types use explicit link handling. The generic shell endpoint can open an existing directory or an allowlisted web URL.
- Styled HTML export includes a CSP. PDF rendering remains in the protected application session. Markdown recovery and profile state remain local. Renderer diagnostics stay in its console and automatic crash dump collection is off.
- Packaging disables RunAsNode, Node options and inspector CLI arguments, sets the embedded ASAR integrity fuse and requires ASAR-only loading. Electron supplies runtime embedded ASAR validation on Windows and macOS. Linux qualification checks archive bytes independently. Platform verification belongs to the packaged-app smoke pass. See [Stage 07](tasks/ETAPA-07.md) for findings, evidence and limits.

## 14. Secure updates

- `main/updates/index.ts` owns update state, cancellation, bounded retries and scheduling. Settings sends actions through the trusted `mt::updates::*` IPC and receives a typed snapshot. Background discovery requires the persisted `automaticUpdateChecks` opt-in. The renderer receives display data and progress without paths, downloads or installer arguments.
- `main/updates/github.ts` selects the highest stable semantic version from published releases in the fixed `rsehenth/markdown-core` repository. It uses unauthenticated main-process requests with bounded responses and allows a single HTTPS redirect from the exact release asset URL to GitHub's release CDN.
- `common/updates/manifest.ts` verifies the detached ECDSA P-256/SHA-256 signature against the owner-approved Markdown Core SPKI. The manifest binds product, repository, channel, version, tag, notes, platform, architecture, distribution, asset filename, size and SHA-256. `main/updates/storage.ts` verifies the actual staged bytes. Windows EXEs ship without Authenticode and can trigger SmartScreen.
- `markdown-core-update.json` keeps the Windows-only canonical schema 1 and `.sig` wire format accepted by 1.0.0. `markdown-core-update-linux.json` and `markdown-core-update-mac.json` each use canonical schema 2 with a signed top-level platform. Each has its own `.sig`. The selected release must be newer than the installed version and the platform, architecture and delivery format must match. The updater checks the exact GitHub asset name, URL and published size before offering a package, then validates the transferred size and SHA-256 against the signed metadata. A missing platform offer does not trigger a fallback to another platform or an older release.
- The NSIS installer writes a distribution marker. After explicit confirmation, `SessionHost` checkpoints and closes all editors, rechecks the staged file and confirms no editor opened during verification. The main process starts that EXE once with `--updated`. The portable launcher and ZIP distribution recheck bytes before showing verified files for manual replacement.
- Packaged Linux x64 identifies AppImage by the runtime `APPIMAGE` path and resources under `APPDIR`. The installation marker identifies DEB. AppImage reuses the safe close and re-verification transaction, then reveals the verified file for manual replacement. DEB reveals the re-verified package and instructs the user to quit before opening it with the system installer. Ordinary quit uses `SessionHost` to handle unsaved documents. Cancel keeps the edits open, and Save persists them before exit. The updater writes only its own history and staging files within the profile and performs no privileged Linux operation.
- Experimental macOS distribution follows the running application's architecture. Verification prefers a signed DMG, with ZIP as a fallback for the same architecture. Both use manual replacement outside the updater. A main-process gate disables production macOS discovery and download until homologation, Developer ID signing and Apple notarization. The manifest signature is a separate check.
- Builds ship with `publish: null`. Signing happens on the owner's machine with the existing private key kept outside the repository. See the [release manual](RELEASE-MANUAL.html) and [Stage 10C evidence](tasks/ETAPA-10C.md).

## 15. Build and packaging

- Scripts: root proxies to `packages/desktop`; `setup` (`pnpm install --frozen-lockfile --ignore-scripts` + `pnpm tsx scripts/postinstall.ts`), `dev` (`electron-vite dev`), `build` (`electron-vite build`), `build:unpack` (`minify-locales` + `electron-vite build`), `build:win:x64` (minify-locales + electron-rebuild + electron-vite build + electron-builder `--win --x64 --publish never`), plus mac/linux targets.
- Supported environment (Stage 00B): Node `24.24.0` LTS validated (`^22.12.0 || ^24.0.0`), pnpm `10.33.4` pinned by `packageManager`, `.nvmrc` set to `24.24.0`. `.npmrc` does not pin `msvs_version`; `node-gyp` auto-detects VS 2022/2026. Windows requires the matching Spectre-mitigated libraries (VS 2026 / MSVC 14.51: `Microsoft.VisualStudio.Component.VC.14.51.x86.x64.Spectre`). The official install uses `--ignore-scripts` plus the explicit postinstall so `electron-rebuild` uses its project-local `node-gyp` instead of relying on a global `node-gyp` in PATH.
- `packages/desktop/electron.vite.config.ts` defines `MARKDOWN_CORE_VERSION` and `MARKDOWN_CORE_VERSION_STRING` from the desktop package version. Since Stage 02B the renderer JavaScript is minified (`build.minify: true`). CSS minification stays off because lightningcss rejects an invalid upstream rule.
- `postinstall` (`scripts/postinstall.ts`): ensures native-keymap source, downloads Electron binary, runs patch-package, electron-rebuild, minifies locales, emits Muya typings.
- GitHub automation (Stage 00B): upstream release, website deploy and sponsor workflows were removed; remaining workflows are PR validation (`build`, `lint`, `test`, `e2e`, Muya checks) plus `validate-licenses` (push `main`). No automatic publishing workflow exists; `.github/actions/setup` defaults to Node `24.24.0`.
- `electron-builder.yml` (Stage 00 identity): `appId: com.markdowncore.app`, `productName: Markdown Core`, `win.executableName: MarkdownCore`, artifact names `markdown-core-*`, file association ProgId `MarkdownCore.Document`, NSIS script updated to `MarkdownCore.exe` and own uninstall settings folder.
- Windows targets include NSIS, ZIP and the single-executable portable launcher. x64 is the release validation target. The update schema also recognizes arm64 artifacts for separately validated builds.
- Linux x64 (Stage 10A): targets are `AppImage` and `deb` only, artifact names `markdown-core-linux-x64-${version}.${ext}`, `toolsets.appimage: '1.0.3'` (static runtime, no FUSE2 requirement), and `desktopName: markdown-core.desktop` with `linux.syncDesktopName: true`. The generated desktop entry uses `StartupWMClass=markdown-core`, `%U`, `Categories=Utility;TextEditor;`, the Markdown Core 512 px icon, and `MimeType=text/markdown;text/plain;text/x-log;`. No `--no-sandbox` flag is configured. The DEB keeps electron-builder's AppArmor and `chrome-sandbox` setup, adds `libxkbfile1` and t64-compatible dependency alternatives (`libgtk-3-0t64 | libgtk-3-0`, `libatspi2.0-0t64 | libatspi2.0-0`), and uses `build/linux/after-install.tpl` / `after-remove.tpl`. A pnpm patch (`patches/app-builder-lib@26.18.1.patch`, registered in `patchedDependencies`) hardens the generated AppImage `AppRun`: it never adds `--no-sandbox` automatically and exits with a clear message when unprivileged user namespaces are unavailable. See [Stage 10A](tasks/ETAPA-10A.md); homologation scope is WSL Ubuntu 26.04 with WSLg.
- Website and Muya have separate toolchains; website is not packaged into the desktop app.

## 16. Dependencies and licenses

- Production dependencies are declared in `packages/desktop/package.json` and `packages/muya/package.json`; the official lockfile is `pnpm-lock.yaml`.
- License validation script: `pnpm run validate-licenses` (uses `license-checker` with allowlist in `scripts/thirdPartyChecker.ts`).
- Notice generation script: `scripts/generateThirdPartyLicense.ts` writes `packages/desktop/build/THIRD-PARTY-LICENSES.txt`.
- `THIRD_PARTY_NOTICES.md` at repository root contains the Stage 00 third-party notice summary and license texts.
- Main license families observed: MIT (majority), Apache-2.0 (webfontloader, parts of ced), ISC/Apache-2.0 (ced), MPL-2.0 OR Apache-2.0 (dompurify), BSD-3-Clause (vega-embed), BlueOak-1.0.0 (minimatch and siblings). No dependency uses the MarkText update server.

## 17. Planned feature reuse matrix

| Planned capability                     | Exists in base | Reuse notes                                                                            |
| -------------------------------------- | -------------- | -------------------------------------------------------------------------------------- |
| Auto language detection                | No             | Add detection on unlabeled fences; Prism loader and language selector reusable         |
| IDE-like highlighting                  | Partial        | Prism lazy grammars + CodeMirror modes exist; token/theming improvements possible      |
| Line numbers on all code blocks        | Partial        | `codeBlockLineNumbers` + gutter implementation exist, default off                      |
| Copy whole document Markdown           | No             | `muya.getMarkdown()` and clipboard IPC reusable                                        |
| Copy each code block                   | Yes            | `.mu-code-copy` per block with feedback                                                |
| Themes and skins                       | Yes            | 33 themes + Prism pairing + `customCss`                                                |
| Independent code colors                | Partial        | Prism CSS files and custom CSS; dedicated preference missing                           |
| Error/warning/success/log visuals      | Partial        | GitHub Alerts extension (opt-in) + inline diff/highlight syntax; log styling missing   |
| Reading / editing / source modes       | Yes            | Reading mode, Muya WYSIWYG, CodeMirror source mode                                     |
| Offline operation                      | Partial        | Core editing local; optional network use is controlled by preferences and user actions |
| PT-BR / EN-US                          | Partial        | `en` and generic `pt`; dedicated `pt-BR` and Muya UI review pending                    |
| Windows 10/11 x64 installer + portable | Partial        | NSIS + zip targets and portable data folder convention exist                           |

## 18. Identity changes applied in Stage 00

- Product/executable/app ID/artifact names in `packages/desktop/electron-builder.yml` and `packages/desktop/package.json`.
- `productName: Markdown Core` in desktop package metadata; workspace package renamed to `markdown-core` with scripts and filters updated.
- Main process: `APP_NAME` / `APP_ID` constants, `setAppUserModelId`, crash reporter metadata, CLI usage/version/dev/portable paths, keytar service name, default `AppPaths` userData directory.
- Renderer: document title, window title app name, about dialog name, locale brand strings (English and all bundled translations), index.html title.
- Help links point to the official Markdown Core repository. The Stage 00 release isolation is preserved by the fixed repository and public pins in the Stage 08B updater.
- Windows NSIS: own ProgId (`MarkdownCore.Document`), `MarkdownCore.exe`, uninstall targets `%APPDATA%\Markdown Core` only.
- Attribution preserved in LICENSE and README (the About screens dropped the on-screen notices in Stage 08D).

## 19. Stage 08A: Settings experience, document formats and file associations

- **Document formats** (`common/filesystem/fileFormats.ts`): separates Markdown extensions (`.md`, `.markdown`, `.mdown`, `.mkd`, `.mkdn`, plus legacy `.mdwn`, `.mdtxt`, `.mdtext`, `.mdx`) from plain-text (`.txt`, `.text`, `.log`) and configuration (`.ini`, `.cfg`, `.conf`) extensions. Non-Markdown formats skip Muya mounting/parsing, render in CodeMirror (`mode: null` or conservative `properties` highlighting with plain-text fallback), preserve UTF-8/UTF-16/UTF-32 BOM and LF/CRLF line endings verbatim, and reject binary buffers via `BinaryFileError`.
- **Settings UI** (`renderer/src/prefComponents/`): reorganized into 8 categories (`general`, `appearance`, `editor` with Editing/Markdown/Files & Encoding/Images & Tools sub-tabs, `fileAssociations`, `updates` placeholder, `privacy`, `keybindings`, `about`), responsive at `<= 720px`, with search routing directly to sub-tabs and redirects for legacy category URLs.
- **File associations** (`main/fileAssociations/windowsRegistry.ts`, `main/ipc/fileAssociations.ts`, `build/windows/installer.nsh`): per-user Windows registration using `MarkdownCore.Document`, `MarkdownCore.PlainText`, and `MarkdownCore.Config`, `OpenWithProgids`, `Capabilities\FileAssociations`, and `RegisteredApplications`, with read-only `UserChoice` status detection and dedicated `ms-settings:defaultapps` launch. Automated tests run via an injected in-memory runner; unpackaged builds skip registry writes and queries. See [Stage 08A](tasks/ETAPA-08A.md). All three ProgIDs show the document icon `resources/icons/md.ico`; the application keeps its own logo.

## 20. Stage 08D: first-run guide, About and printing

- **Welcome guide** (`renderer/src/components/welcome/`): an asynchronously loaded dialog in the editor window. The main process (`main/app/welcomeState.ts`) decides when it is due: the version or the installation id differs from the one in `<userData>/welcome-state.json`, which is written when the guide is dismissed. The NSIS installer writes a new id to `resources/markdown-core-nsis` as the last step of a successful install or update; on Linux the DEB post-install writes `<resources>/markdown-core-deb` as its last step and post-remove deletes it on a real removal. Windows portable/ZIP, AppImage and development copies have no marker and follow the version only. The renderer asks for the guide after the window documents are loaded, so it opens over them, and one window at a time can hold it. On the very first start of a new profile without a file the app also writes `common/welcome.md` to `<userData>/Welcome.md` and opens it. Help can reopen the guide at any time. It reuses the theme previews, preference store and file-association panel, and adds no process or window. On non-Windows platforms the file-association step is read-only and hides Windows-only registration/default-app controls; Linux default applications are never changed.
- **About** (`renderer/src/components/about/aboutContent.vue`): the single body used by the Help dialog and by Settings. Upstream notices are not shown on screen; they ship as `resources/licenses/Markdown-Core.txt` and `resources/licenses/THIRD_PARTY_NOTICES.md`.
- **Printing**: Markdown tabs keep the existing Muya export path. Plain-text and configuration tabs print their live text as escaped preformatted markup (`renderer/src/util/plainTextHtml.ts`); the system print dialog is always shown.
- **Preference persistence**: `fileAssociations` is written only after it has been chosen, so a new profile keeps the installer selection. See [Stage 08D](tasks/ETAPA-08D.md).

## 21. Stage 10A: Linux support

- **Distribution**: Linux x64 builds produce portable AppImage and Debian/Ubuntu-compatible DEB packages. RPM, Flatpak, Snap and ARM64 are deferred. The AppImage uses electron-builder's static runtime (no FUSE2 requirement); the DEB preserves electron-builder's `chrome-sandbox` and AppArmor handling. No `--no-sandbox` flag is configured. The patched `AppRun` in the AppImage probes unprivileged user namespaces and exits with a clear message rather than disabling the sandbox automatically. Homologation was performed only on WSL Ubuntu 26.04 with WSLg, not as a universal compatibility claim.
- **Desktop integration**: `packages/desktop/package.json` sets `desktopName: markdown-core.desktop`; the generated desktop entry opens `%U` arguments (paths and `file://` URIs), uses the Markdown Core icon, `StartupWMClass=markdown-core`, `Categories=Utility;TextEditor;` and MIME types `text/markdown`, `text/plain` and `text/x-log`. Electron's single-instance lock and `second-instance` handler reuse the existing CLI parser for a running window. The Linux editor window icon resolves from `__static` like the Settings window.
- **Welcome Board**: the DEB post-install writes `/opt/Markdown Core/resources/markdown-core-deb` with a fresh id as its last step; post-remove cleans it only on a real removal. `readDebInstallId()` reads it on Linux, while AppImage builds have no marker and follow the application version. File associations on non-Windows are read-only in Settings and the guide; default applications are never changed.
- **Native modules**: `ced`, `keytar` and `native-keymap` are rebuilt for Electron 45/ABI 150 on Linux. The DEB declares `libsecret-1-0`, `libxkbfile1` and t64-compatible GTK/AT-SPI alternatives. `keytar` uses the desktop Secret Service provider; keyboard mapping uses X11/XWayland.
- Stage 10C supports signed checks and verified downloads for these packages. See the [Stage 10A package homologation](tasks/ETAPA-10A.md) and [Stage 10C update evidence](tasks/ETAPA-10C.md).

## 22. Stage 10B: experimental macOS support

- **Distribution**: separate `arm64` and `x64` DMG and ZIP packages (`markdown-core-mac-${arch}-${version}.${ext}`), macOS 13+. Each architecture is built on matching hardware by `.github/workflows/macos-build.yml`, which never publishes.
- **Signing**: `mac.identity: '-'` (ad-hoc), not notarized. Developer ID signing and notarization are prerequisites for a supported distribution.
- **Integration**: the inherited `open-file`, `activate`, Dock menu and application menu flows are used. `CFBundleDocumentTypes` declares every supported format with `LSHandlerRank: Alternate`.
- **Welcome Board**: no installer marker, so it follows first run and version changes only.
- Stage 10C adds DMG and ZIP verification. Production macOS update offers remain disabled pending real-Mac homologation, Developer ID signing and Apple notarization.

See [Stage 10B](tasks/ETAPA-10B.md).

## 23. Stage 10D: release candidate

Windows x64 and Linux x64 use the same sanitized source snapshot, frozen lockfile, Electron 45.8.2 and existing AppImage security patch. The build outputs are versioned distributions. Qualification records archive, runtime and updater evidence per package.

The Windows manifest remains schema 1 for the public 1.0.0 verifier. Linux uses its own schema 2 manifest. Both bind the bytes of the definitive packages. The macOS workflow produces experimental artifacts separately, and the main-process gate keeps its production update offers disabled. See the [candidate report](tasks/ETAPA-10D.md) and [release manual](RELEASE-MANUAL.html).

## 24. Stage 11A: tabs, document path and layouts

- **Tabs** reuse the existing strip, drag reorder (`useTabReorder`), context menu and session close flow. Only the active document is rendered; a tab holds state, not a view tree.
- **Path** is the title bar breadcrumb (`pathBreadcrumb`), now the full path. The text opts out of the drag region so its tooltip receives hover.
- **Layouts** are the `documentLayout` preference, applied as a class on the editor area that overrides the width variables. They do not touch themes or document bytes. CodeMirror is refreshed on change.
- **Focus** suppresses the side bar and outline without changing the stored window layout; asking for either panel leaves Focus.
- **Tab bar visibility** is the global `showTabBar` preference. Window layouts still carry `tabBar.visible` for format compatibility, but restoring ignores it, so no way of creating a window can override the user's choice. The retired `tabBarVisibility` key is not reused.
- **Preview requests** are recorded as soon as `mt::open-file` arrives, before the asynchronous path check, so the last click wins even if an earlier check finishes later.

## 25. Stage 11B: line numbers, guides and line presentation

- **Preferences** `sourceCodeLineWrapping`, `lineGuides` and `highlightActiveLine` join the existing `sourceCodeLineNumbers`, `codeFontFamily` and `lineHeight`. The status bar View menu (`statusBar/viewOptions.vue`) edits the same keys as Preferences.
- **Source editor** options map to CodeMirror's `lineNumbers`, `lineWrapping` and `styleActiveLine`. `lineHeight` is bound to the source container. CodeMirror is refreshed after a font, size or spacing change so the cursor keeps matching the text.
- **Line guides** are one CSS repeating gradient per text block (`.line-guides` on the editor area), with a period of `1lh`, so each wrapped row gets a rule. There are no per-line elements, observers or measurements. They cover CodeMirror lines and Muya paragraphs, headings below level 2 and code blocks; tables, previews and diagrams are left alone. Nothing reaches the document, the clipboard or export output.
- **Rendered Markdown line numbers** were evaluated and left out. Muya's state keeps no source positions, and numbering the visual rows would invent numbers that change with the window width. Source mode is the numbered view; code blocks keep their own numbering.

## 26. Stage 11C: formatting side panel

- `components/formatPanel/index.vue` is mounted by `editorWithTabs`, which is now a grid: tabs, then the document area beside the panel, then document notices. Below 780 px of editor width the panel lies over the document, and gives way while the find bar is open.
- **Editing** reuses the `format` and `paragraph` bus events behind the application menu, so selection, undo history, encoding and line endings follow the existing paths. The panel adds no editing logic. Buttons are disabled when the document is plain text, in Reading mode or in Source mode.
- **Active state**: the editor store keeps the selection summary it already builds for the application menu (`selectionMenu`, `selectionFormats`), cleared when the tab changes or closes. `formatPanel/actionState.ts` turns it into pressed and available flags, mirroring `main/menu/actions/paragraph.ts` and `format.ts`; a rule changed there has to change in both.
- **Appearance** is `statusBar/viewOptionFields.vue`, shared with the status bar View menu (`extended` adds the panel-only controls). Every control writes an existing preference.
- **State**: the `showFormatPanel` preference, off by default, applies to every window. The Focus layout suppresses the panel without changing the preference.
- **Keyboard**: opening from the keyboard moves focus into the panel, because Tab cannot leave the editor; Escape returns to it. Buttons act on the Enter `keyup`, since acting on `keydown` let the engine take focus mid-press and misplace its floating toolbar.
- **Icons** are the engine's existing PNG glyphs used as CSS masks, so they follow the theme text color. No assets were added.

## 27. Stage 11D: reading presets, focus reading and reading position

- **Presets** (`util/readingPresets.ts`) are named values for typography preferences; the active one is derived, so there is no second source of truth. `readingPresetPrevious` holds what the first preset replaced. `paragraphSpacing` and `pageMargin` become CSS variables on the editor area, applied only away from the engine defaults; inside lists the spacing is capped at the engine's 0.5 em and tight lists are left alone. `components/readingPresetPicker` is the one selector, mounted by the panel, the View menu and Preferences.
- **Focus reading** is the `immersive` flag of the layout store: it joins `focusLayout`, so every panel that respects Focus respects it. `components/focusBar` owns progress, Escape and the temporary typography, which it patches into the preferences store without sending it to the main process, and reverts on unmount.
- **Reading position** (`services/readingPositions.ts`) keeps a closed document's `DocumentViewState` in local storage, with `windowSession` attaching it to documents that arrive without a session view. Stage 11E adds anchored position records (see below).

## 28. Stage 11E: anchored reading positions and smart navigation

- **Anchors** (`shared/readingAnchor.ts`, `renderer/util/readingAnchor.ts`, `services/documentViewState.ts`): `DocumentViewState` carries optional `renderedAnchor` and `sourceAnchor` records. Rendered anchors keep the heading level/index/occurrence and a short text fingerprint, the block tag/fingerprint, block offset and relative offset; source anchors keep the logical line and relative offset. Text is fingerprinted, never stored; both keep a pixel fallback. The snapshot codec normalizes and validates the anchors, so session checkpoints and the local reading-position history share one record. Restoring prefers the anchor even when the content hash no longer matches; caret/selection restore still requires the hash. When the anchor cannot be resolved, the stored pixel offset is clamped and applied. Preference and layout changes route through the existing `keepReadingPlace` helper, including preset batches and zoom.
- **Bookmarks** (`services/bookmarks.ts`, `store/navigation.ts`, `components/navigationPopover/index.vue`): per-document records keyed by path or untitled document id in `localStorage` (`markdownCore.bookmarks`), capped at 200 documents and 50 bookmarks each. Names and anchors are normalized, empty records removed, and records follow rename/Save As. The status bar Navigation popover lists the current document's bookmarks with jump, inline rename and remove, plus add at the current position. No document or configuration file receives markers.
- **History** (`services/navigationHistory.ts`): per-window in-memory back/forward stacks with 60 entries. Deliberate navigations record the origin before moving: heading jumps, search results, bookmarks, Go to Line and find steps. Forward entries clear on a new navigation and closed tabs are pruned. Shortcuts are `Alt+Left`/`Alt+Right` (Windows/Linux) and `Command+[`/`Command+]` (macOS); View > Navigation, the popover and the command palette expose the same commands.
- **Go to Line** (`components/goToLine/index.vue`, `services/viewNavigation.ts`): an inline prompt measured against CodeMirror's logical line count, entered from the status bar line count, Edit > Go to Line or the command palette. Ctrl+G conflicts with existing order-list (Windows/Linux) and Find Next (macOS) bindings, so it is not reassigned; the command remains bindable in keyboard settings. Plain-text/configuration files and Markdown Source mode are supported; rendered Markdown reports that it is unavailable.
- **Find in Open Documents** (`services/openDocumentSearch.ts`, `components/sideBar/search.vue`): a Folders/Open Documents scope in the existing sidebar search panel. Open-document search scans only the live `tab.markdown` values (including unsaved edits), groups matches per document, yields every 200 lines for cancellation, and caps matches at 1,000 per document and 5,000 total. It never touches the disk. Result clicks navigate to a source range in the active source editor or rendered Muya selection; the destination tab switches through the pending view-navigation hook, preserving other tabs and selections.
- **Sections** (`util/markdownSections.ts`): ATX and Setext parsing skips front matter and fenced code and computes section boundaries by heading level. The outline context menu exposes Copy Section as Markdown (raw Markdown, trailing separator blanks trimmed, no UI artifacts or line numbers) and Collapse/Expand Section. Copy goes through the existing clipboard IPC and never writes files.
- **Folding**: Stage 11E reuses the engine's transient heading folds. `Muya` gains only `setHeadingFold` and `getHeadingFold` wrappers, while `toggleFold`, `revealElement` and `unfoldAllSections` already existed. Outline toggles preserve the reading place where possible and refresh the active heading; search results and anchor navigation call `revealElement` to unfold hidden targets. Folds are not serialized into Markdown or undo history, and Setext headings remain unfolded.
- **Current heading**: the outline keeps its highlight while reading and pauses automatic outline scrolling while the user scrolls or clicks in the outline; document wheel/pointer/keyboard navigation resumes following.
- **Keybinding and history commands**: `view.navigate-back`, `view.navigate-forward` and `edit.go-to-line`, `edit.find-in-open-documents`, `edit.add-bookmark` are registered as renderer commands and main-menu commands; descriptions come from the new `navigation` locale section. Default keybindings add `Alt+Left`/`Alt+Right` and leave Go to Line, Find in Open Documents and Add Bookmark unbound by default, avoiding `Ctrl+G`/`Cmd+G` conflicts. The new preferences-free navigation data stays local; no document text is stored.

## 29. Stage 11F: technical log analysis

- **View** (`components/logAnalysis/index.vue`): a read-only CodeMirror 5 instance with its default viewport margin, absolutely positioned over `.document-body`. The editor underneath stays mounted and `inert`, keeping its text, history and scroll. `lineNumberFormatter` maps filtered rows back to original line numbers and an overlay mode marks levels, timestamps and matches in drawn rows only.
- **Analysis** (`util/logAnalysis.ts`): pure functions. A level opening a line comes from `findStatuses(line, 'log')` in `@muyajs/core/utils/semanticStatus`; pipe, `level=`/`severity=` and JSON-line layouts are handled here, so rendered Markdown highlighting is unchanged. Lines are split as CodeMirror splits them, grouped into records and classified once, in cancellable slices.
- **State** (`store/logAnalysis.ts`): per tab and per session. While active, the renderer blocks edit, paragraph and format actions, `mt::update-document-mode` disables the same menu items as Reading Mode without locking the tab, and navigation to a bookmark, history entry or search result closes the view.
- **Export**: `mt::log-analysis::export` shows the save dialog in the main process, refuses the source file and writes with `writeMarkdownFile`, preserving encoding, BOM and line ending.

See the [Stage 11F report](tasks/ETAPA-11F.md).

## 30. Stage 11G: release qualification

- **Welcome Board** (`main/app/welcomeState.ts`, `components/welcome/index.vue`): the dismissed version and installation ID determine eligibility. NSIS and DEB write a new installation ID on successful installation. Other distributions use the first-run and version-change rules. The update step uses the bundled translations for all 14 locales.
- **Demonstration document** (`common/welcome.md`): first run without a file creates `Welcome.md` with exclusive creation. An existing copy is opened as-is. The board's demo action opens the bundled content as a new untitled tab.
- **Release**: Windows x64 NSIS, portable and ZIP and Linux x64 AppImage and DEB are built from one sanitized source commit. Windows retains schema 1 for the public 1.0.0 and 1.1.0 clients. Linux uses its existing schema 2 manifest. The production SPKI and ECDSA P-256/SHA-256 verification remain in place.
- **Platform scope**: Stage 11G exercises application behavior on Windows and inspects Linux packages. The 1.1.0 qualification remains the latest Linux functional evidence. macOS retains its experimental status and disabled production update offers.

See the [Stage 11G report](tasks/ETAPA-11G.md). Release 1.3.0 keeps the same packages, manifest schemas and key; see its [release report](tasks/RELEASE-1.3.0.md).
