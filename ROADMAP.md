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

### Stage 01 — Code experience foundation

- Copy the whole document as Markdown (toolbar/command and keyboard shortcut; reuse `muya.getMarkdown()` and clipboard IPC).
- Decide and implement the default/UX for line numbers on all code blocks (the `codeBlockLineNumbers` option and gutter already exist).
- Polish per-code-block actions/copy feedback only where needed (individual code block copy already exists).
- Define the theme architecture for independent code color customization (Prism theme files and `customCss` already exist as a base).
- Automatic programming-language detection for unlabeled fenced code blocks.
- Evaluate IDE-like highlighting improvements on top of Prism/Muya.

### Stage 02 — Themes and visual semantics

- Final visual identity, logo and application icons.
- Modern, minimal UI cleanup without replacing the editing engine.
- Custom themes and skins.
- Independent code color palette configuration.
- Visual treatment for errors, warnings, success messages and logs (GitHub Alerts already provide an extensible base).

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

## Feature reuse from MarkText v0.24.0

| Planned capability                | Status in upstream base                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Reading / editing / source modes  | Already available (WYSIWYG Muya, CodeMirror source mode, reading mode)                                       |
| Syntax highlighting               | Already available via Prism (lazy-loaded grammars) and CodeMirror modes                                      |
| Line numbers on code blocks       | Available as an option (`codeBlockLineNumbers`), default off                                                 |
| Copy individual code block        | Already available on code blocks with feedback                                                               |
| Copy whole document Markdown      | Not available as a dedicated action                                                                          |
| Automatic language detection      | Not available (language comes from the info string)                                                          |
| Themes / skins                    | 33 built-in themes, paired Prism themes, `customCss` preference                                              |
| Independent code colors           | Partial (Prism theme files and custom CSS; no dedicated preference)                                          |
| Error/warning/success/log visuals | Partial (GitHub Alerts extension, opt-in); no log-level rendering                                            |
| Export HTML / PDF                 | Already available (styled HTML, PDF, Pandoc conversions)                                                     |
| PT-BR / EN-US                     | English and generic Portuguese (`pt`) exist; no dedicated `pt-BR` locale yet                                 |
| Offline operation                 | Local editing is offline; PlantUML defaults to a remote server and uploaders need review                     |
| Windows x64 distribution          | NSIS + zip targets exist; portable data folder convention exists; installer identity must stay fork-specific |
