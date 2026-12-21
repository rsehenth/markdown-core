# Stage 00B — Build Environment Sanitation and GitHub Integration

## 1. Objective and scope

Consolidate the Stage 00 changes, fix the reproducibility of the Windows build environment, integrate the project with the official GitHub repository, preserve upstream history, and prepare a reliable base for the next stages.

No new product features or UI redesigns were implemented. No installer or release was produced.

## 2. Final build environment

| Item                     | Value                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------- |
| Supported Node.js        | Node.js `24.24.0` LTS validated; supported engine range `^22.12.0                                        |     | ^24.0.0` (Node 26 excluded) |
| Node.js pin              | `.nvmrc` = `24.24.0`                                                                                     |
| Package manager          | pnpm `10.33.4` preserved via `packageManager`; official lockfile unchanged                               |
| Windows toolchain        | Visual Studio Build Tools 2026 (18.6.11819.183), MSVC 14.51.36231                                        |
| Spectre libraries        | Installed with owner authorization: `Microsoft.VisualStudio.Component.VC.14.51.x86.x64.Spectre`          |
| Python                   | 3.14.11 (used by node-gyp)                                                                               |
| Official install command | `pnpm run setup` = `pnpm install --frozen-lockfile --ignore-scripts` + `pnpm tsx scripts/postinstall.ts` |

Local validation used a portable Node.js `24.24.0` distribution from the session scratch directory. The system Node.js installation and system PATH were not modified.

### Resolutions

- **Node 26 out of the CI matrix / Vitest worker timeouts:** Node `24.24.0` LTS was validated. Vitest default pools work under Node 24 (no `vmThreads` workaround needed); the supported engine range excludes Node 26.
- **pnpm 10.33.4 launcher:** with Node 24, pnpm delegates to the pinned pnpm `10.33.4` correctly. `pnpm install --frozen-lockfile --ignore-scripts` and `pnpm run setup` completed successfully.
- **node-gyp not on PATH:** the official setup explicitly runs the project postinstall after `--ignore-scripts`. `scripts/postinstall.ts` rebuilds native modules through the project-local `electron-rebuild` (which resolves its own `node-gyp`), so no global `node-gyp` is required in PATH.
- **MSVC 2022 vs. installed VS 2026:** the `msvs_version=2022` pin was removed from `.npmrc`; `node-gyp` auto-detects VS 2026 (and still supports VS 2022).
- **Missing Spectre-mitigated libraries:** the VS Build Tools 2026 component `Microsoft.VisualStudio.Component.VC.14.51.x86.x64.Spectre` was installed with owner authorization. The local `node_modules` Spectre-removal workaround from Stage 00 was deleted with `node_modules`; a clean install rebuilt `native-keymap` with its Spectre mitigation intact.

### Clean install validation

- Removed all workspace `node_modules`, generated `packages/muya/lib` and minified locales.
- Ran `pnpm run setup` under Node `24.24.0` + pnpm `10.33.4`: exit code 0.
  - `pnpm install --frozen-lockfile --ignore-scripts`: lockfile up to date; 1883 packages linked in 16m 34.5s (slow HDD).
  - `scripts/postinstall.ts`: Electron binary, patch-package, electron-rebuild for `ced`, `keytar`, `native-keymap`, locale minification, and Muya typings all completed.
- `pnpm-lock.yaml` remained unchanged.

## 3. Git and GitHub integration

| Item                     | Value                                                                 |
| ------------------------ | --------------------------------------------------------------------- |
| Repository               | <https://github.com/rsehenth/markdown-core>                           |
| Visibility               | Public                                                                |
| Remote state before push | Empty repository (no refs), default branch `main`                     |
| Branch                   | `main`                                                                |
| `origin`                 | `https://github.com/rsehenth/markdown-core.git`                       |
| `upstream`               | `https://github.com/marktext/marktext.git`                            |
| Local `user.name`        | `rsehenth`                                                            |
| Local `user.email`       | `260291348+rsehenth@users.noreply.github.com`                         |
| Upstream base            | MarkText `v0.24.0`, commit `d6c5db07b1943e1a0ffcd03b3b0cbfc497642b83` |

The existing `.git` history was preserved; no reinitialization occurred. No force push or history rewrite was used.

## 4. Repository security and workflows

- `.gitignore` updated to ignore `.commandcode/` (agent/tool configuration) in addition to existing ignores for `node_modules`, `out`, `dist`, caches, logs and temporary artifacts.
- Secret scan over tracked files found no private keys, tokens or credentials; no `.env`/credential files are tracked.
- Placeholder repository URLs were replaced by the official `https://github.com/rsehenth/markdown-core` in package metadata, main-process Help links and documentation.
- Upstream publishing/infrastructure files removed:
  - `.github/workflows/release.yml` (GitHub Release publishing)
  - `.github/workflows/website-deploy.yml` (Cloudflare website deployment)
  - `.github/workflows/current-sponsors.yml` (upstream sponsor update automation)
  - `.github/FUNDING.yml` (upstream funding links)
- Remaining workflows:
  - PR validation: `build.yml`, `lint.yml`, `test.yml`, `e2e.yml` and Muya workflows.
  - `validate-licenses.yml`: PR and push to `main` when `package.json`/`pnpm-lock.yaml` change.
  - No remaining workflow publishes releases, packages or websites. The first push to `main` does not trigger publishing; it may only trigger license validation.
- `.github/actions/setup/action.yml` default Node version updated to `24.24.0`.
- Issue templates, PR template, `CONTRIBUTING.md`, `AGENTS.md`, `README.md`, `docs/ARCHITECTURE.md` and `ROADMAP.md` adapted to the official repository and Node 24 baseline.
- Upstream update servers remain unreachable by design (`publish: null`, guarded updater); Help links point to the official Markdown Core repository.

## 5. Roadmap updates

- Stage 00B recorded as complete.
- Added Stage 05 — Performance and packaging optimization: memory, large-document rendering, lazy loading of Mermaid/Vega/KaTeX/Prism grammars/libraries, startup time, package size.
- Added Stage 06 — Security and offline hardening: IPC scheme/path allowlists, Electron permission handler, CSP review, dev/prod web security, local PlantUML/offline integrations, Markdown Core-owned update channel and sanitization boundaries.
- Stage 01 wording adjusted so existing upstream features are reused, not reimplemented.

## 6. Validation results

| Check                                                                                         | Result                                                                                                                                            |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frozen lockfile (`pnpm install --frozen-lockfile --lockfile-only` and clean `pnpm run setup`) | Passed; `pnpm-lock.yaml` unchanged                                                                                                                |
| `pnpm run typecheck`                                                                          | Passed                                                                                                                                            |
| ESLint on changed source files                                                                | No issues (Node 24 emits only a module-typeless config warning)                                                                                   |
| Targeted unit tests (7 specs, default Vitest pool)                                            | 7 files, 123 passed, 1 skipped (Windows-only skip in `cli-parser.spec.ts`)                                                                        |
| License validation                                                                            | Passed; same license summary as Stage 00                                                                                                          |
| `pnpm run build:unpack`                                                                       | Passed: main 1,123.35 kB, preload 48.60 kB, renderer built                                                                                        |
| `electron-builder --win --x64 --dir --publish never`                                          | Passed: `MarkdownCore.exe` present, no `app-update.yml`                                                                                           |
| Isolated-profile smoke test                                                                   | Opened, rendered, edited and saved small document; large document (~196 KB) rendered (~3.7 s, ~1.11 GiB working set); titles show `Markdown Core` |
| Original MarkText profile (`%APPDATA%\marktext`)                                              | Unchanged (72 files, SHA-256 snapshot identical)                                                                                                  |

## 7. Commits and synchronization

- Initial integration commit: `e4e7a585cd12777fa226e0689b76743c457cdb38` — `chore: initialize Markdown Core from MarkText v0.24.0` (contains the homologated Stage 00 changes and Stage 00B sanitation/integration).
- Branch `main` was pushed to `origin` and tracks `origin/main`; the remote `refs/heads/main` matched the pushed commit.
- A follow-up documentation commit records the final Git verification; no force push or history rewrite was used.

## 8. Pending items and recommendations

- The machine's system Node remains 26.15.1; developers must select Node `24.24.0` (`.nvmrc`) for supported builds. Do not use Node 26.
- The portable Node 24 validation distribution was kept only in the session scratchpad; install/select Node 24 LTS through the owner's preferred tool before continuing.
- GitHub workflows were audited statically; no remote CI run has been triggered by this stage's push except the normal push event path rules.
- Security/offline audit items remain tracked in `ROADMAP.md` Stage 06.
- Upstream branding assets, website and translations remain unchanged; no installer/release was built.
- Do not start Stage 01 automatically; await owner approval.
