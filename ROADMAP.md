# Markdown Core Roadmap

## Vision

Markdown Core is an improved alternative to MarkText for developers, technical documentation, code, logs and reports. It preserves MarkText's simplicity, stability and editing engine while improving code presentation, copy workflows, theming, alerts and the reading/editing experience.

Markdown Core is **not** an IDE: no language servers, embedded terminals, project build systems or full code-editor features are planned.

## Status

### Stage 00 — Fork, initial integration and technical audit (complete)

- Import MarkText `v0.24.0` with full Git history.
- Independent `main` branch and `upstream` remote.
- Controlled Markdown Core identity (product name, executable, app ID, user-data directory, update isolation).
- Technical architecture audit and documentation.
- Local build and isolated-profile smoke validation.

### Stage 00B — Build environment sanitation and GitHub integration (complete)

- Node `24.24.0` LTS validated; Node 26 excluded by the supported engine range.
- pnpm `10.33.4` and the upstream lockfile preserved.
- Reproducible install flow: `pnpm run setup` (`pnpm install --frozen-lockfile --ignore-scripts` + explicit postinstall), using the project-local `electron-rebuild`/`node-gyp`.
- MSVC version auto-detection (VS 2022/2026); Spectre libraries are documented as a Windows build prerequisite instead of weakening `native-keymap`.
- Official GitHub repository integrated; upstream publishing workflows removed.
- Roadmap updated with dedicated performance and security/offline stages.

## Planned stages

Stages are indicative; each one requires owner approval before implementation. Existing upstream capabilities must be reused instead of reimplemented.

### Stage 01 — Visual identity, UI/UX and initial experience (complete, approved by the owner)

- Original logo, application and file icons, interface tokens and About dialog.
- Compact top bar (new, open, save, copy all, view modes, theme, settings), status bar and recent documents.
- Copy the whole document as Markdown.
- Line numbers on code blocks by default; code block header with the declared language.
- Reading-mode typography. See `docs/tasks/ETAPA-01.md`.

### Stage 01B — Final adjustments (complete, approved by the owner)

- Configurable keyboard shortcut, Edit menu entry and command-palette entry for Copy all.
- Duplicated reading and settings controls removed; contrast of the new chrome reviewed across the 33 themes.
- Display scaling checked at 100%, 125% and 150%. See `docs/tasks/ETAPA-01B.md`.

### Stage 02 — Smart Syntax Engine (complete, approved by the owner)

**Priority requirement: reduce the cost of line numbers on code blocks.** They stay enabled by default. Stage 02 measured about −1.89 s and −139 MiB on a 220.5 KiB document with 1,400 code blocks versus the Stage 01 base commit, with line numbers still enabled. Remaining cost versus disabled is +1.70 s and +42 MiB (reduced from +3.53 s and +176 MiB). See `docs/tasks/ETAPA-02.md`.

- Deterministic offline language detection for unlabeled fenced code blocks, with explicit language priority, cached/visible-only scheduling, bounded samples and Plain Text fallback for ambiguous snippets.
- Code block header with explicit or automatically detected language, discreet auto indicator, clickable manual override through the existing language input/picker, line numbers and per-block copy.
- Line numbers rewritten: single cached text node per non-wrapped block, no per-block observers, shared visible-only layout manager for wrapped blocks, and no duplicate startup Prism render.
- Fixed insufficient contrast across all 33 themes, including Ulysses (body/sidebar/toolbar/status), small interface text, icons, controls, notification colours and primary buttons.
- New preference: automatic code-block language detection (enabled by default, live toggle, persisted with schema/defaults/search entry); line-number and wrap preferences reused.
- Independent interface/document/code theme architecture, custom skins, independent code palette and log/error visual semantics remain reserved for a later authorized stage (Stage 04 architecture as directed).

### Stage 02B — Advanced performance and memory optimization (complete, approved by the owner)

Measured on the same machine, documents and harness before and after (medians; see `docs/tasks/ETAPA-02B.md`). Stress document: 225.6 KiB, 1,400 code blocks, line numbers on.

- Stress document: ready 2.89 s → 1.44 s; aggregate working set 877 → 587 MiB (634 → 527 MiB after a forced GC); live DOM nodes 74.5k → 41.4k; keystroke latency in a code block 93 → 66 ms.
- Cost of line numbers on the stress document: +0.06 s and +13–25 MiB (Stage 02: +1.70 s and +42 MiB).
- Small document: ready 0.94 s → 0.78 s; working set 426 → 412 MiB (private 151 → 138 MiB). Time to window 0.49 s → 0.39 s.
- Opening a document rendered it three times (`setCursorByOffset` rebuilt the tree twice); it now renders once.
- Offscreen code blocks stay plain text until they near the viewport; `electron-updater` loads on demand; renderer JavaScript is minified; per-keystroke TOC comparison and content hashing no longer allocate per character or walk reactive proxies.
- The 250–350 MiB small-document target is not reachable while Electron runs four processes: about 274 MiB of the aggregate figure is shared binary pages counted once per process. Private working set is about 138 MiB.

### Stage 03 — Advanced Reading Experience (complete, approved by the owner)

- Improve Ulysses blockquote and GitHub Alert contrast, code-comment readability in the reviewed themes, and footnote readability.
- Review one technical document in light, dark and Ulysses themes at standard and narrow widths.
- Reuse the existing reading-mode preference, navigation, code-block controls and clipboard workflows. See `docs/tasks/ETAPA-03.md` for evidence and limitations.
- The previously listed export and offline work is outside the approved Stage 03 scope and remains subject to owner prioritization.

### Stage 04 — Advanced Theme Engine (complete, technically approved by the owner with reservations)

- Linked theme by default; optional independent interface, document and code themes, accent color and restore defaults.
- Two original code palettes; code comments readable in all 33 themes; `var(--sideBarTitleColor)` fixed and CSS minification enabled. See `docs/tasks/ETAPA-04.md`.
- Future improvements, not scheduled: custom theme presets and validated local theme import.

### Stage 05 — Smart Technical Reports (complete, technically approved by the owner)

- Reading mode colors explicit status words (English and Brazilian Portuguese) in tables, lists, status lines and plain-text or log blocks. On by default, with a preference to disable it.
- Painted through the CSS Custom Highlight API: no document DOM, Markdown or clipboard changes; declared and detected languages stay with Prism. See `docs/tasks/ETAPA-05.md`.
- Future improvements, not scheduled: editing mode, exported documents, and technical identifiers such as hashes, versions and test counters.

### Stage 06 — Final Performance and Memory Optimization (complete, technically approved by the owner)

Measured before and after on the same machine, documents and harness; see `docs/tasks/ETAPA-06.md`.

- Large tables: reading mode on 500 rows 4.5 s → 0.32 s and on 1,000 rows 17.7 s → 0.64 s. A 2,000-row table, which did not open within 30 s, takes 1.3 s.
- 10,000-line log: private working set 496 → 235 MiB; keystroke 146 → 45 ms; reading mode 1.1 s → 0.08 s. All log levels near the viewport are colored, without the previous limit of 2,000 per block.
- Stress document (1,400 code blocks): reading mode 0.71–1.03 s → 0.41–0.43 s; keystroke 54–73 → 43–46 ms.
- The 800 px look-ahead now works inside the editor's scroll container.
- Startup, opening time, and the memory of small and ordinary documents did not change.
- Removed the unused `deep-equal` and `@types/deep-equal` dependencies.
- Rejected after measurement: lazy-loading CodeMirror and KaTeX, releasing ordinary code blocks offscreen, and debouncing `json-change`.
- Remaining limits: large tables are not virtualized (about 113 ms per keystroke and 0.5 GiB of private memory at 2,000 rows), and private memory grows while scrolling through large documents.

### Stage 06B — Document Integrity (complete, approved by the owner)

- Diagnosed the intermittent E2E failure when closing a modified document in reading mode: a race in the test, not a defect in the application. The old test could also pass without exercising Cancel.
- The corrected test verifies that Cancel keeps the document and its edits, Save writes before closing, and Discard requires its own confirmation. See `docs/tasks/ETAPA-06B.md`.

### Stage 07 — Security, Privacy and Offline Hardening (complete, technically approved by the owner)

- Default-deny Electron permissions and renderer network access. External resources use explicit preferences or user actions.
- Validate application IPC senders, scope document resources, and allowlist the OS shell operations exposed by the editor.
- Audit untrusted content, on-disk data, clipboard handling, dependencies and repository supply-chain controls.
- See [Stage 07](docs/tasks/ETAPA-07.md) for the original validation and Stage 07B for the final release-security assessment.

### Stage 07B — Security Release Gate (complete, technically approved by the owner)

- Completed dependency and Electron security triage, privileged IPC and supply-chain review, and Windows dirty-draft line-ending validation.
- Block the stable release while any reachable critical or high-severity vulnerability in the distributed application or release build remains unmitigated.
- The owner approved progression to Stage 08A. Apply the mandatory testing, performance, architecture, English documentation and clipboard protection policies in `AGENTS.md` throughout.
- See the [Stage 07B release-security assessment](docs/tasks/ETAPA-07B.md). Stable Windows distribution remains gated on the packaged-app, update and signing checks in Stage 08C.

### Stage 08A — Settings Experience and File Associations (complete, technically approved by the owner)

- Redesigned Settings with 8 structured categories (General, Appearance, Editor and Reading with sub-tabs, File Associations, Updates placeholder, Privacy and Security, Keyboard Shortcuts, About), preserved search with sub-tab routing, legacy redirects, and responsive layout down to narrow widths.
- Centralized 11 supported association extensions (`.md` primary; `.markdown`, `.mdown`, `.mkd`, `.mkdn`, `.txt`, `.text`, `.log`, `.ini`, `.cfg`, `.conf` optional) in `common/filesystem/fileFormats.ts`.
- Plain-text and configuration documents bypass Muya, use CodeMirror (`mode: null` for plain text/log and conservative `properties` highlighting with plain-text fallback for config), preserve content/EOL/BOM, reject binary content and incompatible encodings (`IncompatibleEncodingError`), warn before normalizing mixed line endings on save, and keep Copy All and Save working.
- Added safe Windows per-user handler registration (`OpenWithProgids`, `Capabilities`, `RegisteredApplications`; zero `UserChoice` writes), honest handler vs default-app status, `ConfiguredExtensions` sync for fresh profiles, and `ms-settings:defaultapps` access.
- Prepared the NSIS installer custom association-selection page defaulting to `.md` only, with Select All, Deselect All, and scoped uninstall cleanup.
- Updated EN-US and PT-BR translations (plus parity across all 14 locales) and validated on Electron `45.8.2` (`Chromium 156.0.8078.159`, `Node.js 24.24.0`, `ABI 150`). See [Stage 08A](docs/tasks/ETAPA-08A.md). Real installer validation, OS-level file-association verification, and interactive mixed-EOL normalization dialog validation remain in Stage 08C.

### Stage 08B — Secure Automatic Updates and Release Signing (complete, technically approved by the owner)

- Discover published stable releases from `rsehenth/markdown-core` through manual or opt-in background checks. Settings shows signed release notes, download progress and verification results in English and Brazilian Portuguese.
- Sign release manifests using the approved Markdown Core ECDSA P-256 signing identity. The application pins the approved public SPKI and checks the SHA-256 of downloaded artifacts against the signed manifest. Windows EXEs ship without Authenticode and may trigger SmartScreen.
- Launch verified NSIS updates in update mode after the editor close transaction and a fresh integrity check. Offer verified manual replacement for Windows portable and ZIP distributions.
- The owner approved the original local integration, the manifest-only trust policy and the production public SPKI. The pin is embedded in source. Release readiness still requires final signed metadata and packaged Windows validation. See the [Stage 08B report and release procedure](docs/tasks/ETAPA-08B.md).

### Stage 08C — Final Validation, Localization and Packaging

- **Awaiting owner qualification:** Windows association-status corrections and updated developer attribution were built into a replacement 1.0.0 candidate. Additional VM testing was waived; Windows 10 compatibility and unexecuted scenarios remain unverified. The replacement manifest signature and artifact digests have been verified. See the [Stage 08C report](docs/tasks/ETAPA-08C.md).
- Complete the PT-BR and EN-US localization review, including Muya UI. The current baseline provides `en` and generic `pt`.
- Validate the Windows 10/11 x64 NSIS installer with optional file associations and the portable distribution. Test installation, upgrade and uninstallation in isolated environments.
- Reduce application and package size, including Electron packaging, ASAR contents and unused assets or locales.
- The historical Windows restore-after-restart test remains open.
- Verify packaged Electron fuses, document recovery, file associations, offline behavior, manifest signatures, and artifact hashes. Record the production inventory and verify the final EXEs have no Authenticode signature.
- Validate native close confirmation with unsaved changes in the packaged application. See [Stage 06B](docs/tasks/ETAPA-06B.md). Cover Save, Don't Save, Cancel, Escape and the dialog close button. Test closing a window and quitting with one or several modified documents.

### Stage 08D — First-run experience, project identity and usability

- **Complete, approved by the owner:** welcome guide on new profiles (reopenable from Help), one shared About presentation naming the project owner, a toolbar print button, and fixes for plain-text printing and for the installer's association selection on new profiles. The definitive 1.0.0 packages were built from this stage, and their signed manifest is verified. See the [Stage 08D report](docs/tasks/ETAPA-08D.md).

### Stage 08E — Final performance and memory audit (waived by the owner)

- The owner waived this stage on 2026-12-22: about 180-190 MB at idle is satisfactory for the Electron architecture. Only a short Welcome Board regression check was run; see the [Stage 08D report](docs/tasks/ETAPA-08D.md#memory-regression-check).

### Stage 08F — Public README and project presentation

- **Complete, approved by the owner:** new English README with an original SVG banner and three screenshots of the definitive 1.0.0 build. Documentation only; application source, release artifacts and the signed manifest are unchanged. See the [Stage 08F report](docs/tasks/ETAPA-08F.md).

### Stage 09 — Official Release

- Publish approved Markdown Core 1.0.0 artifacts and signed update metadata to GitHub Releases manually, after explicit owner approval. Markdown Core owns the release and update infrastructure.

## Markdown Core 1.1.0 — multiplatform expansion

Windows x64 and Linux x64 are the stable distribution targets. Windows qualification focused on Windows 11 x64. Windows 10 and Windows on ARM remain unqualified. Linux testing covered Ubuntu 26.04.1 under WSLg. Physical Linux systems and other distributions remain unqualified. macOS distribution is experimental.

### Stage 10A.0 — Welcome Board after installation and updates (complete, approved by the owner)

- The guide is due after every installation, reinstallation and version change, with a "What's New" step on updates. See the [Stage 10A.0 report](docs/tasks/ETAPA-10A-0.md).

### Stage 10A — Linux adaptation (complete, approved by the owner; homologated on WSL Ubuntu with WSLg)

- Linux x64 AppImage and DEB packages (`markdown-core-linux-x64-1.1.0.AppImage` and `.deb`), desktop entry, Markdown Core icon, MIME associations and file/URI opening through the existing single-instance flow.
- Welcome Board after DEB install/reinstall/upgrade and AppImage version changes; Linux file associations are read-only and default applications are never changed.
- AppImage `AppRun` never adds `--no-sandbox` automatically; when unprivileged user namespaces are unavailable it exits with a clear message instead of disabling the Chromium sandbox.
- Native modules `ced`, `keytar` and `native-keymap` rebuilt for Electron 45 on Linux. Stage 10C adds signed Linux update checks.
- See the [Stage 10A report](docs/tasks/ETAPA-10A.md). Homologation scope is WSL Ubuntu 26.04 with WSLg only.

### Stage 10B — macOS adaptation (experimental)

- Configuration for separate arm64 and x64 DMG/ZIP packages, ad-hoc signing, document types that do not take over default applications, and a manual build workflow. See the [Stage 10B report](docs/tasks/ETAPA-10B.md).
- The final workflow passed package checks on Apple Silicon and Intel, including two previously pending ARM64 E2E cases. Physical Mac validation, Developer ID signing and Apple notarization remain pending. The production updater stays disabled. See the [macOS workflow run](https://github.com/rsehenth/markdown-core/actions/runs/51330123635).

### Stage 10C — Secure multiplatform updates (complete, technically approved by the owner)

- Keep the Windows 1.0.0 manifest and signature contract for updates to 1.1.0. Linux x64 AppImage and DEB use a separate signed manifest and manual installation.
- Settings directs DEB users to quit and handle unsaved documents before opening the verified package with the system package installer.
- Verify architecture-specific DMG and ZIP packages. macOS distribution is experimental, and production update offers stay disabled pending homologation, Developer ID signing and Apple notarization.
- Show platform, architecture, distribution, signed release notes and transfer verification in Settings. The new update strings are translated in all 14 bundled locales. Automatic checks remain opt-in.
- Sign and verify each supported platform manifest locally before separately approved publication. See the [Stage 10C report](docs/tasks/ETAPA-10C.md) and [release manual](docs/RELEASE-MANUAL.html).

### Stage 10D — Definitive 1.1.0 release (artifacts approved)

- The owner approved the Windows x64 NSIS, portable and ZIP packages and Linux x64 AppImage and DEB packages built from the same sanitized snapshot.
- Both production signatures were verified. The original Windows 1.0.0 updater accepted the signed 1.1.0 offers for all three Windows distributions in a controlled test.
- The four ad-hoc signed macOS packages stay separate, with the production updater disabled. Publication of the stable release requires final owner approval. See the [Stage 10D report](docs/tasks/ETAPA-10D.md).

## Markdown Core 1.2.0 — Editor Experience Edition

A hybrid editor for Markdown, technical documents, configuration files and plain text, built on the existing Electron, Vue, Muya, PrismJS and CodeMirror architecture. Windows and Linux are supported; macOS stays experimental. Each stage needs the owner's homologation and authorization before the next one starts. Split View is backlog only and is not part of 1.2.0.

### Stage 11A — Workspace, tabs and reading layouts (homologated)

- Tab bar visible by default with file-type icons, same-name disambiguation and keyboard navigation; full document path above it.
- Document, Wide, Technical Editor and Focus layouts, independent of Reading, Editing and Source modes and of themes. See the [Stage 11A report](docs/tasks/ETAPA-11A.md).

### Stage 11B — Technical reading and line guides (homologated)

- Optional, independent line numbers, line guides, active-line highlight and word wrap, with monospaced font and line spacing, in Preferences and in a View menu in the status bar. Presentation only.
- Numbers follow logical lines in text files and Source mode. Rendered Markdown gets guides but no document line numbers, because the engine keeps no source positions. See the [Stage 11B report](docs/tasks/ETAPA-11B.md).

### Stage 11C — Collapsible formatting panel (homologated)

- A panel on the right of the document area, collapsed by default, with text, paragraph and insert buttons that run the existing editor commands and show the formatting at the cursor, and appearance controls over the existing preferences. See [Stage 11C report](docs/tasks/ETAPA-11C.md).
- Markdown has no paragraph alignment, text color or per-text fonts, so none of them writes to the file: alignment is shown disabled with an explanation, and table columns keep their alignment in the table toolbar. Underline is stored as `<u>`, which the engine already edits.
- Editing buttons are disabled in Reading mode, in Source mode and for plain-text and configuration files.

### Stage 11D — Reading presets and advanced focus (homologated)

- Comfortable, Compact, Extended reading, Technical and Custom presets over the existing typography preferences, independent of themes and layouts.
- A temporary focus reading view with progress, quick text size and preset, optional paragraph highlight and Escape to restore the interface.
- Last reading position per document, kept locally, limited and optional. See the [Stage 11D report](docs/tasks/ETAPA-11D.md).

### Stage 11E — Smart navigation (homologated)

- Anchored reading positions: Markdown blocks and headings, logical lines in text and configuration files, relative offsets inside the anchor and a pixel fallback. Restores survive preset, font, width and external content changes, and session checkpoints keep the anchors; no document text is stored.
- Local per-document bookmarks in a compact Navigation popover in the status bar: add, jump, rename, remove, bounded storage and relocation after rename or Save As. Nothing is written to documents or configuration files.
- Bounded per-window back/forward navigation history for heading jumps, search results, bookmarks, Go to Line and find steps, with `Alt+Left`/`Alt+Right` on Windows and Linux and `Command+[`/`Command+]` on macOS.
- Go to Line for Source mode and plain-text/configuration files, with the real logical line numbers, from the status bar line count, the Edit menu and the command palette. `Ctrl+G` remains order-list on Windows and Linux and Find Next on macOS, so it was not reassigned; the command stays available for user binding.
- Find in Open Documents reuses the existing sidebar search panel with a Folders/Open Documents scope switch, groups matches per open document with counts, includes unsaved changes, and supports cancellation and bounded results without scanning the disk.
- Copy Section as Markdown and Collapse/Expand Section from the outline context menu. Section boundaries follow heading hierarchy, skip front matter and code fences, preserve Markdown structure and hidden content, and do not add UI artifacts to the copied text.
- Section folding reuses the engine's existing heading fold state, with two thin public wrappers in Muya; Setext headings remain unfolded. Search results reveal folded sections, and folding keeps the reading place where possible.
- The outline highlights the current heading during document scroll and stops auto-scrolling while the user browses the outline, resuming on document navigation.
- See the [Stage 11E report](docs/tasks/ETAPA-11E.md).

### Stage 11F — Technical log analysis (closed with Stage 11G authorization)

- Optional per-tab Log Analysis view for text documents, never enabled automatically, for FATAL, CRITICAL, ERROR, FAIL, WARN, SUCCESS, PASS, INFO, DEBUG and TRACE, in line-start, `| LEVEL |`, `level=`/`severity=` and JSON-line layouts.
- Whole-document counters, combinable level filters and text search, occurrence navigation, real line numbers, stack traces kept with their record, and copy or export of the filtered lines, clearly separate from copying the whole document.
- A read-only, virtualized view over the unchanged editor; documents are never modified. See the [Stage 11F report](docs/tasks/ETAPA-11F.md).
- Not covered: syslog and logcat levels and numeric JSON levels.

### Stage 11G — Final qualification and release 1.2.0 (published)

- Qualify editor workflows on Windows using disposable profiles. Check Linux x64 package integrity and contents, with functional evidence carried forward from 1.1.0. Prepare five packages from one reviewed source commit and unsigned Windows and Linux manifests for owner homologation. See the [Stage 11G report](docs/tasks/ETAPA-11G.md).
- The owner reported manual homologation on December 24, 2026, then signed the Windows and Linux manifests. Both signatures were verified with the approved public key, together with the sizes and digests of the five packages.
- Published on December 24, 2026 with owner authorization. The 1.0.0 and 1.1.0 updater source finds 1.2.0 through the public channel. The owner homologated a manual upgrade from 1.1.0. A disposable published 1.1.0 copy found, verified and downloaded 1.2.0; installation by the updater was not tested.
- Open limitations: the Windows executables have no Authenticode signature; Windows 10 and Windows on ARM remain unqualified; Linux 1.2.0 coverage is package integrity and contents, with functional evidence from 1.1.0; macOS remains experimental with production update offers disabled; the reviewed dependency findings are deferred; and the open validation issue below is unresolved.

### Stage 12 — Official website (planned, after the 1.2.0 release)

### Backlog

- Split View.
- Separate default document layouts for Markdown and plain-text files. Stage 11A keeps one global layout.
- Render only the visible rows of very large tables in rendered Markdown.
- Ship only the packages the main process loads. `app.asar` also carries the renderer packages already bundled in `out` (see the [post-1.2.0 audit](docs/tasks/AUDIT-POST-1.2.0.md)).
- Source line numbers in rendered Markdown, if the engine ever records source positions.

## Open validation issue

<a id="required-before-the-first-stable-release"></a>

- On the Windows development machine, two `issue-5685-opened-files-resize`, four `sidebar-auto-reveal-528` and two `sidebar-drag-move` cases fail identically on the untouched 1.1.0 commit (`9b155507`). Not yet investigated.
- On the same machine, one `find-replace` (Escape on code fence metadata), one `find-session-5960` (close button), five `host-keybindings` and all fourteen `i18n-shell` reading-mode cases fail on the Stage 11A bundle too (found during Stage 11B). Not yet investigated.
- On the same machine, `search-prefill-from-selection` selects `fox ` with the trailing space under Electron 45 / Chromium 156. The same result occurs on the older 1.1.0 build `dec102af`, so it is not caused by Stage 11E. Not yet investigated.
- Investigate the pre-existing failure of the `multi-folder-sidebar` E2E spec: it times out waiting for the application to close after `SIGKILL`, identically on `cd8e7e6b` (before Stage 01), so the restore-after-restart assertions never run on Windows.

## Feature reuse from MarkText v0.24.0

| Planned capability                | Status in upstream base                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Reading / editing / source modes  | Already available (WYSIWYG Muya, CodeMirror source mode, reading mode)                                       |
| Syntax highlighting               | Already available via Prism (lazy-loaded grammars) and CodeMirror modes                                      |
| Line numbers on code blocks       | Available as an option; on by default since Stage 01; optimized in Stage 02                                  |
| Copy individual code block        | Already available on code blocks with feedback                                                               |
| Copy whole document Markdown      | Added in Stage 01 (top bar)                                                                                  |
| Automatic language detection      | Added in Stage 02 for unlabeled fenced blocks (offline heuristics, visible-only, cached)                     |
| Themes / skins                    | 33 built-in themes, paired Prism themes, `customCss` preference                                              |
| Independent code colors           | Done in Stage 04 (code theme preference; see `docs/tasks/ETAPA-04.md`)                                       |
| Error/warning/success/log visuals | Done in Stage 05 for reading mode (see `docs/tasks/ETAPA-05.md`); GitHub Alerts remain opt-in                |
| Export HTML / PDF                 | Already available (styled HTML, PDF, Pandoc conversions)                                                     |
| PT-BR / EN-US                     | English and generic Portuguese (`pt`) exist; no dedicated `pt-BR` locale yet                                 |
| Offline operation                 | Core editing works offline. Stage 07 requires opt-in for remote images and PlantUML.                         |
| Windows x64 distribution          | NSIS + zip targets exist; portable data folder convention exists; installer identity must stay fork-specific |

## Markdown Core 1.3.0

Markdown Core 1.3.0 was published on December 25, 2026: [release notes and downloads](https://github.com/rsehenth/markdown-core/releases/tag/v1.3.0). It collects the changes in the next three sections. Windows x64 and Linux x64 packages follow the 1.2.0 procedure; macOS is not part of it. The owner reported having homologated the builds on another notebook, without results for individual scenarios. See the [1.3.0 release report](docs/tasks/RELEASE-1.3.0.md).

## Heading insertion and path bar — included in 1.3.0

The owner homologated the three changes below on December 24, 2026.

- The formatting panel button shows a bold "A".
- A "+" button beside the index title inserts an H1–H6 heading at the cursor, in editing and source code modes.
- The full file path moved from the title bar to a slim bar below the status bar.

Open limitations: in the published 1.2.0, an available update raises no notification (it appears only in Preferences → Updates); the index is not rebuilt while typing in source code mode, so a heading inserted there appears after returning to editing mode.

## Update notice — included in 1.3.0

Homologated by the owner on December 24, 2026.

- When an automatic check (still optional and off by default) finds a version, one window shows a notice with **View details** and **Dismiss**. The notice waits while the welcome guide is open, so it never covers its buttons. A dismissed version is not announced again, including after a restart. A manual check reports its result in Preferences → Updates, with a distinct icon for update available, up to date and error.
- Nothing is downloaded or installed without a click. The check, the public key and manifest verification are unchanged, and macOS stays disabled.

Tested on Windows with disposable profiles: updater unit tests with mocked network and signing key (notice once, dismissal across restart, no notice for manual, up-to-date and offline checks); Electron UI tests with simulated states (keyboard use, both themes, the three results); and unpacked ZIP-type builds against the public 1.2.0 release, one reporting 1.1.0 (notice about one minute after launch, verified manifest, no download, no repeat after restart) and one reporting 1.2.0 (manual check reports up to date).

Not tested: download and installation, installed (NSIS) and portable launchers against the public release, a real network outage in a packaged build, Linux, macOS, screen readers and native review of the new translations. The full suites were not run.

## Performance audit and document icon — included in 1.3.0

Findings, measurements and limitations are in the [post-1.2.0 audit](docs/tasks/AUDIT-POST-1.2.0.md).

- The source view draws only the visible lines, typing in large rendered documents restyles far fewer elements, and large documents parse in linear time.
- Files opened by default with Markdown Core get their own document icon. The application icon is unchanged.
- The owner homologated the audit build and the icon on December 24, 2026, and on December 25, 2026 the corrected build, which keeps the position in documents with long wrapped lines.
- Still untested: an installer with the new icon, Explorer in the light theme, Linux, macOS, screen readers and the complete suites.
