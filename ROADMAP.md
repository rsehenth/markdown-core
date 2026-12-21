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

### Stage 02 — Smart Syntax Engine (implemented, awaiting owner approval)

**Priority requirement: reduce the cost of line numbers on code blocks.** They stay enabled by default. Stage 02 measured about −1.89 s and −139 MiB on a 220.5 KiB document with 1,400 code blocks versus the Stage 01 base commit, with line numbers still enabled. Remaining cost versus disabled is +1.70 s and +42 MiB (reduced from +3.53 s and +176 MiB). See `docs/tasks/ETAPA-02.md`.

- Deterministic offline language detection for unlabeled fenced code blocks, with explicit language priority, cached/visible-only scheduling, bounded samples and Plain Text fallback for ambiguous snippets.
- Code block header with explicit or automatically detected language, discreet auto indicator, clickable manual override through the existing language input/picker, line numbers and per-block copy.
- Line numbers rewritten: single cached text node per non-wrapped block, no per-block observers, shared visible-only layout manager for wrapped blocks, and no duplicate startup Prism render.
- Fixed insufficient contrast across all 33 themes, including Ulysses (body/sidebar/toolbar/status), small interface text, icons, controls, notification colours and primary buttons.
- New preference: automatic code-block language detection (enabled by default, live toggle, persisted with schema/defaults/search entry); line-number and wrap preferences reused.
- Independent interface/document/code theme architecture, custom skins, independent code palette and log/error visual semantics remain reserved for a later authorized stage (Stage 04 architecture as directed).

### Stage 03 — Reading, editing, export and offline

- Refine reading, editing and source-code modes (all three already exist).
- Improve HTML/PDF export for technical documents and logs (existing exporters are reusable).
- Ensure all core features work offline, including diagrams with local rendering options instead of the default remote PlantUML server.

### Stage 04 — Localization and distribution

- Official PT-BR and EN-US languages (including Muya UI); `en` and generic `pt` exist today.
- Windows 10/11 x64 installer and portable distribution.
- Release and update infrastructure owned by Markdown Core (manual, explicit publishing only).
- Offline verification.

### Stage 05 — Performance and packaging optimization

Objective: reduce memory usage, startup time and package size without removing features.

- Establish reproducible performance baselines (startup, memory, small/large documents, bundle sizes).
- Reduce memory consumption and rendering time for large documents; the Stage 00 baseline used ~1.1 GiB and ~3.7 s for a ~196 KB document.
- Lazy-load heavy capabilities and libraries on demand: Mermaid, Vega/Vega-Lite, KaTeX, Prism grammars, CodeMirror modes and other large dependencies.
- Evaluate code-splitting and on-demand renderer chunks; avoid eagerly loading every grammar/library.
- Improve startup time and cold-start behavior.
- Reduce application/package size (Electron packaging, asar contents, unused assets/locales).
- Profile and verify regressions with the existing metrics workflow.

### Stage 06 — Security and offline hardening

Tracked from the Stage 00 audit for dedicated treatment:

- IPC hardening: enforce URL scheme allowlists in `mt::shell::open-external` and safe path validation in `mt::shell::open-path`.
- Electron permissions: configure `session.setPermissionRequestHandler` and review default permission behavior.
- CSP review: tighten `img-src`, inline style usage and other policies while preserving Markdown rendering/themes.
- Development vs. production security: keep `webSecurity` enabled outside the minimal dev exception and document it.
- Remote services: make PlantUML local/offline by default and review uploaders and other network-capable integrations.
- Update channel: design a Markdown Core-owned update mechanism; never contact MarkText update servers.
- Sanitization boundaries: keep DOMPurify protections for preview and HTML export when adding features.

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
| Independent code colors           | Partial (Prism theme files and custom CSS; no dedicated preference)                                          |
| Error/warning/success/log visuals | Partial (GitHub Alerts extension, opt-in); no log-level rendering                                            |
| Export HTML / PDF                 | Already available (styled HTML, PDF, Pandoc conversions)                                                     |
| PT-BR / EN-US                     | English and generic Portuguese (`pt`) exist; no dedicated `pt-BR` locale yet                                 |
| Offline operation                 | Local editing is offline; PlantUML defaults to a remote server and uploaders need review                     |
| Windows x64 distribution          | NSIS + zip targets exist; portable data folder convention exists; installer identity must stay fork-specific |
