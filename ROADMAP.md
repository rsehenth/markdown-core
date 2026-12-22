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

### Stage 07 — Security, Privacy and Offline Hardening

Tracked from the Stage 00 audit for dedicated treatment:

- IPC hardening: enforce URL scheme allowlists in `mt::shell::open-external` and safe path validation in `mt::shell::open-path`.
- Electron permissions: configure `session.setPermissionRequestHandler` and review default permission behavior.
- CSP review: tighten `img-src`, inline style usage and other policies while preserving Markdown rendering/themes.
- Development vs. production security: keep `webSecurity` enabled outside the minimal dev exception and document it.
- Remote services: make PlantUML local/offline by default and review uploaders and other network-capable integrations.
- Update channel: design a Markdown Core-owned update mechanism; never contact MarkText update servers.
- Sanitization boundaries: keep DOMPurify protections for preview and HTML export when adding features.
- Offline verification.

### Stage 08 — Final Validation, Localization and Packaging

- Official PT-BR and EN-US languages (including Muya UI); `en` and generic `pt` exist today.
- Windows 10/11 x64 installer and portable distribution.
- Reduce application/package size (Electron packaging, asar contents, unused assets/locales).
- Final validation, including the items under "Required before the first stable release".
- Validate closing with unsaved changes in the packaged application, not covered by Stage 06B (see `docs/tasks/ETAPA-06B.md`):
  - The native confirmation dialog: Save, Don't save, Cancel, Escape and the dialog close button.
  - Closing the whole window and quitting, with one and with several modified documents.

### Stage 09 — Official Release

- Release and update infrastructure owned by Markdown Core (manual, explicit publishing only).

## Required before the first stable release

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
| Offline operation                 | Local editing is offline; PlantUML defaults to a remote server and uploaders need review                     |
| Windows x64 distribution          | NSIS + zip targets exist; portable data folder convention exists; installer identity must stay fork-specific |
