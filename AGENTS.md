# Development Rules

This file provides guidance to AI agents and contributors working on Markdown Core.

## Project Overview

Markdown Core is an Electron + Vue 3 Markdown editor and viewer derived from MarkText. The fork is based on upstream MarkText `v0.24.0` (commit `d6c5db07b1943e1a0ffcd03b3b0cbfc497642b83`). It keeps the Muya editing engine, which supports CommonMark, GitHub Flavored Markdown, math (KaTeX), Mermaid diagrams, PlantUML and multiple editing modes.

- **License**: MIT (original MarkText notices must be preserved)
- **Official repository**: <https://github.com/rsehenth/markdown-core>
- **Upstream**: <https://github.com/marktext/marktext>
- **Own documentation language**: English

## Fork rules for agents

1. Work inside this repository only. Do not touch an installed MarkText application or its `%APPDATA%\marktext` profile.
2. Do not rewrite the upstream engine without a concrete reason. Prefer small, targeted changes.
3. Do not implement future-stage features without explicit approval. Stage 00 is limited to fork integration, identity, audit, documentation and validation.
4. Do not add or upgrade dependencies without first demonstrating the need.
5. Preserve the MIT license and original copyright notices.
6. Never hide errors, failing tests or limitations.
7. Do not push, create remote repositories, publish releases or create installers unless explicitly authorized.
8. Create Git commits only when explicitly requested.
9. Follow the Documentation and Language Policy below (project-owned documentation is in English).

## Testing and Validation Policy (mandatory, all stages)

1. **Quality over quantity.** Prioritize meaningful tests that validate real functionality, critical behavior, security boundaries, and regression risks.
2. **Scope-aware testing.** Run only tests directly related to modified components and their relevant integration points.
3. **No redundant testing.** Do not repeatedly execute tests that have already passed unless subsequent changes can invalidate their results.
4. **No unnecessary full suites.** Full unit, integration, conformance, and E2E test suites must be reserved for release candidates, significant architectural changes, or explicitly authorized audits.
5. **Reuse existing tests.** Prefer extending relevant existing test cases instead of creating redundant test files or overlapping coverage.
6. **Meaningful assertions.** Every new test must verify a relevant behavior, requirement, edge case, or regression. Do not create tests solely to increase test counts or coverage percentages.
7. **Targeted regression validation.** When fixing a defect, execute the affected tests and the minimum necessary integration checks before considering broader validation.
8. **Avoid repeated builds.** Group related changes and perform builds at meaningful validation checkpoints rather than after every minor modification.
9. **Efficient E2E testing.** End-to-end tests must cover critical user workflows. Avoid repetitive scenarios that can be reliably validated through unit or integration tests.
10. **Controlled benchmarking.** Use a consistent methodology and the minimum number of repetitions needed to obtain reliable measurements. Additional runs require a documented reason.
11. **No artificial success.** Never weaken assertions, disable security protections, hide failures, or skip genuine regressions merely to obtain passing results.
12. **Pre-existing failures.** Document confirmed pre-existing failures without repeatedly investigating unrelated defects outside the current scope.
13. **Resource efficiency.** Avoid unnecessary CPU, GPU, memory, disk, network, and AI token consumption during development and validation.
14. **Final validation.** At the end of each stage, run the minimum sufficient combination of type checking, targeted linting, relevant tests, build validation, and smoke testing.
15. **Transparent reporting.** Report what was tested, why it was tested, the results, and what was not tested. Do not present unverified behavior as validated.

## Clipboard Protection Policy (mandatory, all stages)

- Never overwrite, inspect or expose the owner's real clipboard without explicit authorization.
- Prefer mocked clipboard operations and isolated testing.
- Never log or store personal clipboard contents.
- If real clipboard testing is explicitly authorized, minimize side effects and explain any data that cannot be restored safely.
- **Automated tests must never read, write or clear the owner's real clipboard.** No exception is implied by running "only one" spec or by restoring the content afterwards.

Before running any Playwright test:

1. Select spec files by explicit path (`test/e2e/<name>.spec.ts`), never by a generic filter. Path arguments are matched against the full path, so a word that also appears in the worktree folder name selects the whole suite.
2. Run the same command with `--list` first and read the exact list of selected tests.
3. Check the selected specs and every helper they import for clipboard access: `clipboard`, `clipboardHelpers`, copy, cut or paste shortcuts and menu items, and UI buttons that copy.
4. Use only mocks or isolated fixtures. A spec that exercises UI near copy or paste must replace the clipboard entry points before interacting (see `test/e2e/format-panel.spec.ts`).
5. Stop if the selection includes an incompatible test.

Never run the full E2E suite without the owner's explicit authorization.

## Performance and Architecture Policy

- Keep the application lightweight and responsive.
- Prefer simple and maintainable implementations.
- Reuse existing architecture and dependencies whenever possible.
- Avoid unnecessary abstractions, dependencies, background services, and duplicated processing engines.
- Use lazy loading, caching, incremental processing, and efficient rendering when justified.
- Avoid repeated parsing or rendering of unchanged content.
- Do not sacrifice correctness, accessibility, document integrity, or security for performance.
- Measure performance before claiming improvements.
- Do not introduce complexity without a demonstrated technical benefit.

These rules are mandatory for all present and future development stages. Technology choices must be justified by measurable benefits, not popularity or unnecessary architectural complexity. The objective is a fast, reliable, maintainable Markdown editor, not a large or unnecessarily complex IDE.

## Design Policy (mandatory, all stages)

1. Use the Sculta skill to create any new original visual asset.
2. Reuse the existing official assets whenever they are sufficient.
3. Do not create generic illustrations or unnecessary decorative elements.
4. If Sculta is unavailable, do not create new assets by another method without the owner's approval.
5. Review interface changes with the Impeccable and MengTo skills when they are available.
6. Preserve accessibility, contrast, visual identity and consistency across themes.
7. Do not copy the interface of other software wholesale.
8. Prefer a functional, minimal interface.

## Documentation and Language Policy

- English is the official language of Markdown Core's technical documentation.
- All project-owned documentation, architecture records, development reports, roadmaps, technical comments, commit messages, issue templates, pull request templates, changelogs, and release notes must be written in English.
- Preserve original third-party licenses, copyright notices, and upstream attribution.
- User-facing application strings must use the existing internationalization system.
- English and Brazilian Portuguese must remain supported in the application interface.
- Never hardcode user-facing strings when localization is available.
- Technical reports must remain accurate, concise, objective, and consistent.
- Avoid redundant documentation and unnecessary duplication of information.
- Documentation must be updated whenever relevant functionality or architecture changes.

This policy is mandatory for all future development stages and AI agents working on Markdown Core.

The owner's conversations and progress reports may remain in Brazilian Portuguese.

Do not execute builds or automated test suites solely because documentation files were translated. Perform only relevant documentation checks.

## Test commands and rules

- Use targeted Vitest specs for changed code, e.g.:
  `pnpm -C packages/desktop exec vitest run test/unit/specs/titlebar-window-title.spec.ts`
- Run `pnpm run typecheck` when changing TypeScript code.
- Run Muya tests only when touching `packages/muya` or when a desktop change exercises Muya behavior that needs verification.
- Do not run the full desktop unit suite, full Muya suite, conformance suites or Playwright E2E suites by default. Run them only when the change genuinely requires that coverage, and state why.
- Do not run CI-equivalent multi-platform builds locally. Build the desktop bundle (`pnpm run build:unpack`) only when validating build-affecting changes or when the task requires it.
- Never re-run the same failing command without investigating the failure first.
- Never suppress, skip or loosen a failing test to make a change pass.
- If a failure is unrelated to your change, report it with its evidence instead of hiding it.

## Tech Stack

| Layer               | Technology                                                     |
| ------------------- | -------------------------------------------------------------- |
| Language            | TypeScript 6 (strict mode)                                     |
| Desktop shell       | Electron 45                                                    |
| Build system        | electron-vite 6                                                |
| Packaging           | electron-builder 26                                            |
| Frontend            | Vue 3, Pinia 4, Vue Router 5, Element Plus                     |
| Editor engine       | `@muyajs/core` (packages/muya) on ot-json1 + snabbdom + marked |
| Source-code editor  | CodeMirror 5                                                   |
| Syntax highlighting | PrismJS (Muya) + CodeMirror modes                              |
| Unit tests          | Vitest 5                                                       |
| E2E tests           | Playwright                                                     |
| Package manager     | pnpm >= 10 (`pnpm@10.33.4`)                                    |
| Node.js             | `24.24.0` LTS validated (`^22.12.0                             |     | ^24.0.0`; Node 26 not supported) |

## Directory Structure

```text
<repo-root>/
  package.json              Workspace orchestrator (pnpm --filter markdown-core ...)
  pnpm-workspace.yaml       Workspace packages, overrides and allowBuilds
  pnpm-lock.yaml            Single lockfile
  eslint.config.js          Root ESLint flat config (desktop and shared tooling)
  scripts/                  Workspace maintenance scripts
  docs/                     Markdown Core docs (ARCHITECTURE.md, tasks/ETAPA-00.md)
  packages/
    desktop/                Electron app
      electron.vite.config.ts
      electron-builder.yml
      build/                electron-builder resources and NSIS scripts
      static/               Bundled static assets and locales
      test/unit, test/e2e   Vitest and Playwright tests
      src/
        common/             Pure Node utilities shared across processes
        main/               Electron main process
        preload/            Sandboxed contextBridge API
        renderer/           Vue 3 renderer (ESM only)
        shared/             Cross-process types and IPC contract
        types/              Ambient declarations
    muya/                   @muyajs/core editor engine (own tooling; see packages/muya/AGENTS.md)
    website/                Upstream documentation website (not part of the desktop build)
```

## Commands

All commands run from the repository root unless noted.

```bash
pnpm run setup                   # Official install: frozen lockfile + explicit postinstall
pnpm run dev                     # Development mode (isolated markdown-core-dev profile)
pnpm run build:unpack            # Minify locales + electron-vite build (no installer)
pnpm run typecheck               # Generate Muya types + vue-tsc --noEmit
pnpm run lint                    # ESLint
pnpm run format                  # Prettier write
pnpm run test:unit               # Desktop unit tests (use targeted specs first)
pnpm run test:e2e                # Playwright E2E (only when required)
```

`pnpm run setup` runs the same two steps as CI:

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm tsx scripts/postinstall.ts
```

This avoids relying on a global `node-gyp` in PATH; `scripts/postinstall.ts` rebuilds native modules through the project-local `electron-rebuild`.

### Windows build prerequisites

- Node.js `24.24.0` LTS (or another supported `22.12+`/`24.x` release)
- Visual Studio Build Tools 2022 or 2026 with MSVC x64/x86, Windows SDK and the matching Spectre-mitigated libraries
- VS 2026 / MSVC 14.51 component: `Microsoft.VisualStudio.Component.VC.14.51.x86.x64.Spectre`
- `.npmrc` does not pin `msvs_version`; `node-gyp` auto-detects the installed Visual Studio.
- Do not remove `SpectreMitigation` from `native-keymap`; install the component instead.

Single spec examples:

```bash
pnpm -C packages/desktop exec vitest run test/unit/specs/titlebar-window-title.spec.ts
pnpm -C packages/desktop exec vitest run -t 'partial test name'
pnpm -C packages/desktop exec playwright test test/e2e/launch.spec.ts
```

Muya checks:

```bash
pnpm --filter @muyajs/core test
pnpm --filter @muyajs/core test:spec
pnpm --filter @muyajs/core lint
pnpm --filter @muyajs/core check-circular
```

## Code Style

- 2-space indentation, no semicolons, single quotes (desktop); Muya uses its own 4-space/semicolon style.
- TypeScript strict mode. Cross-process types live in `packages/desktop/src/shared/types/`; IPC contract in `packages/desktop/src/shared/types/ipc.ts`.
- The renderer is sandboxed. All Node/OS access goes through preload (`window.electron.*`) and typed IPC.
- Keep conditions free of state-changing operations and keep operation handlers separate from applicability checks.
- Follow `.github/COMMENTING-GUIDELINES.md`: comments explain rationale, invariants or ownership — never restate code.
- `main` and `preload` compile to CommonJS; `renderer` is ESM only. Do not use `require()` in renderer code.

## Architecture Summary

```text
main process      packages/desktop/src/main       Node + Electron APIs, IO, dialogs, windows, watcher, updater
preload           packages/desktop/src/preload    contextBridge surface, typed IPC helpers
renderer          packages/desktop/src/renderer   Vue 3 UI, Pinia stores, Muya host, CodeMirror source mode
Muya              packages/muya                   @muyajs/core, no Electron APIs
```

- Window security: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, CSP in `renderer/index.html`.
- IPC convention: most channels use the `mt::` prefix.
- Path aliases: `@` → `packages/desktop/src/renderer/src`, `common` → `packages/desktop/src/common`, `@shared` → `packages/desktop/src/shared`.
- `@muyajs/core` types are emitted to `packages/muya/lib/types` by `pnpm typecheck` / postinstall.

## Identity rules

- Official repository: `https://github.com/rsehenth/markdown-core`.
- Product name: `Markdown Core`.
- Windows executable: `MarkdownCore.exe`; application ID: `com.markdowncore.app`.
- Default user data: `%APPDATA%\Markdown Core` (or platform equivalent). Dev: `%APPDATA%\markdown-core-dev`.
- Portable data folder: `markdown-core-user-data`.
- Updates use the Markdown Core GitHub repository. Require the owner-approved Markdown Core P-256 SPKI, a valid ECDSA/SHA-256 manifest signature, and a matching SHA-256 for the staged artifact before use.
- Production manifests require authorized signing. Windows EXEs ship without Authenticode and may trigger SmartScreen. Owner approval governs signing and publication. See [Stage 08B](docs/tasks/ETAPA-08B.md).
- Upstream release/website/sponsor publishing workflows were removed in Stage 00B; do not add automatic publishing without explicit owner approval.
- Preserve upstream attribution in LICENSE, README and THIRD_PARTY_NOTICES.md.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full audit and [packages/muya/AGENTS.md](packages/muya/AGENTS.md) for engine-specific rules.
