# Markdown Core

Markdown Core is an open-source Markdown editor and viewer derived from [MarkText](https://github.com/marktext/marktext). It keeps MarkText's WYSIWYG engine and editing model while targeting a better experience for developers, technical documentation, code, logs and reports.

## Status

Markdown Core is developed in owner-approved stages. The application builds and runs with an independent Markdown Core identity. Stage status and planned work are tracked in [ROADMAP.md](ROADMAP.md).

Markdown Core 1.0.0 is the first planned stable Windows x64 release. Release qualification and distribution status are recorded in the [Stage 08C report](docs/tasks/ETAPA-08C.md). The definitive candidate comes from [Stage 08D](docs/tasks/ETAPA-08D.md) (first-run experience and usability); the owner waived the planned Stage 08E memory audit.

Official repository: <https://github.com/rsehenth/markdown-core>

## Upstream base

| Item                | Value                                             |
| ------------------- | ------------------------------------------------- |
| Upstream project    | MarkText — <https://github.com/marktext/marktext> |
| Upstream version    | `v0.24.0`                                         |
| Upstream tag commit | `d6c5db07b1943e1a0ffcd03b3b0cbfc497642b83`        |
| Upstream tag object | `8515d248eeea5228dd77faaef927cf1bceb649a9`        |
| License             | MIT                                               |

The upstream Git history is preserved. The local `main` branch starts at the `v0.24.0` tag; `upstream` points to the original MarkText repository and `origin` points to the official Markdown Core repository.

## Relationship with MarkText

Markdown Core is a fork, not a redistribution of MarkText under the same name. The original MarkText copyright and license notices are preserved in [LICENSE](LICENSE). The project does not use MarkText's update servers, installer identity, application ID or user-data directory.

## Planned capabilities

The roadmap targets:

- automatic programming-language detection;
- IDE-like syntax highlighting;
- line numbers for all code blocks;
- copying the whole document as Markdown;
- copying each code block individually;
- customizable themes and skins;
- independent customization of code colors;
- visual identification of errors, warnings, successes and logs;
- reading, editing and source-code modes;
- a modern, organized and minimal interface;
- low memory usage and fast startup;
- fully offline operation;
- PT-BR and EN-US languages;
- Windows 10 and 11 x64 distribution as installer and portable builds.

Markdown Core is not intended to become a full IDE.

## Repository layout

This is a pnpm monorepo:

```
packages/
  desktop/   Electron + Vue 3 desktop application
  muya/      @muyajs/core — the TypeScript Markdown engine
  website/   Upstream documentation website (not part of the desktop build)
scripts/     Workspace-level maintenance scripts
docs/        Markdown Core documentation
```

## Requirements

- Node.js `24.24.0` LTS recommended and validated (supported lines: `^22.12.0 || ^24.0.0`; Node 26 is not supported by this project)
- pnpm `>= 10` (`packageManager: pnpm@10.33.4` is pinned and used by the lockfile)
- Python 3 and a working C++ toolchain for native dependencies
- Windows 10/11 x64 is the primary target for this fork

### Windows build prerequisites

Install Visual Studio Build Tools (VS 2022 or VS 2026) with the MSVC x64/x86 C++ toolset, a Windows SDK and the matching **C++ Spectre-mitigated libraries** component. For VS 2026 with MSVC 14.51, the component ID is:

```text
Microsoft.VisualStudio.Component.VC.14.51.x86.x64.Spectre
```

Do not remove the Spectre mitigation from `native-keymap`; install the component instead.

## Development

Official installation (uses the official lockfile, then runs the project postinstall explicitly):

```bash
pnpm run setup
# equivalent to:
pnpm install --frozen-lockfile --ignore-scripts
pnpm tsx scripts/postinstall.ts
```

The postinstall downloads Electron, applies patches, rebuilds native modules through the project-local `electron-rebuild`, minifies locales and emits Muya typings.

```bash
# Run in development mode (uses the isolated markdown-core-dev user-data directory)
pnpm run dev

# Typecheck and build without packaging
pnpm run typecheck
pnpm run build:unpack
```

Relevant tests only (see [AGENTS.md](AGENTS.md) for the test policy):

```bash
pnpm -C packages/desktop exec vitest run test/unit/specs/titlebar-window-title.spec.ts
pnpm --filter @muyajs/core test
```

## Independent identity

| Setting                     | Value                                                        |
| --------------------------- | ------------------------------------------------------------ |
| Product name                | Markdown Core                                                |
| Windows executable          | `MarkdownCore.exe`                                           |
| Application ID              | `com.markdowncore.app`                                       |
| Default user data (Windows) | `%APPDATA%\Markdown Core`                                    |
| Development user data       | `%APPDATA%\markdown-core-dev`                                |
| Portable user data folder   | `markdown-core-user-data` next to the app resources          |
| Update channel              | Disabled unless a Markdown Core `app-update.yml` is supplied |

Preferences, logs, recovery/session state and Chromium profile data live under the Markdown Core user-data directory. They are separate from any MarkText installation.

## Documentation

- [ROADMAP.md](ROADMAP.md) — planned product direction
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — confirmed technical architecture and audit
- [docs/tasks/](docs/tasks/) — one execution report per stage (`ETAPA-<stage>.md`)
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — third-party licenses
- [AGENTS.md](AGENTS.md) — development and testing rules for contributors and AI agents

## Attribution and license

Markdown Core is based on MarkText, created by Luo Ran and the MarkText contributors.

Copyright (c) 2017-present Luo Ran

Copyright (c) 2018-present MarkText Contributors

Copyright (c) 2026-present Markdown Core Contributors

Licensed under the [MIT License](LICENSE).
