# Stage 00 — Fork, Initial Integration and Technical Audit

## 1. Objective and scope

Import the upstream MarkText source at the stable `v0.24.0` tag, preserve its Git history and license, create an independent `main` branch for Markdown Core, audit the architecture, apply a controlled Markdown Core identity, build the desktop application, validate it with an isolated profile, and document the results.

No future-stage features were implemented and no installer was produced.

## 2. Upstream source

| Item           | Value                                      |
| -------------- | ------------------------------------------ |
| Repository     | <https://github.com/marktext/marktext>     |
| Tag            | `v0.24.0`                                  |
| Tag object     | `8515d248eeea5228dd77faaef927cf1bceb649a9` |
| Tag commit     | `d6c5db07b1943e1a0ffcd03b3b0cbfc497642b83` |
| Commit date    | 2026-12-02 01:12:03 +0800                  |
| Commit subject | `chore(release): v0.24.0`                  |
| License        | MIT                                        |

### Git state

- `main` was created at the `v0.24.0` tag commit (`d6c5db07...`).
- `upstream` → `https://github.com/marktext/marktext.git` (original repository, full history preserved).
- `origin` → placeholder during Stage 00; replaced by the official repository `https://github.com/rsehenth/markdown-core.git` in Stage 00B (`docs/tasks/ETAPA-00B.md`).
- The cloned `develop` branch remains available for reference.
- Stage 00 changes were left uncommitted in the working tree for owner homologation; they were committed in the Stage 00B initial integration commit (`e4e7a585cd12777fa226e0689b76743c457cdb38`).

## 3. Environment

> Stage 00B note: the Node 26 environment below was the Stage 00 observation; the validated build baseline is now Node `24.24.0` LTS (`docs/tasks/ETAPA-00B.md`).

| Item                             | Value                                      |
| -------------------------------- | ------------------------------------------ |
| OS                               | Windows 10/11 (build 10.0.26300, x64)      |
| Node.js                          | v26.15.1                                   |
| npm                              | 11.21.3                                    |
| pnpm (global)                    | 12.10.1                                    |
| pnpm (project `packageManager`)  | 10.33.4                                    |
| Visual Studio                    | Build Tools 2026 (VS 18, MSVC 14.51.36231) |
| Python                           | 3.14.11                                    |
| MSVC Spectre-mitigated libraries | Not installed                              |

## 4. Dependency installation and Windows findings

The official `pnpm-lock.yaml` was used throughout; the lockfile was never modified.

Findings and workarounds applied only to the local environment:

1. **`node-gyp` not on PATH.** The pnpm 10.33.4 run failed while compiling `ced`/`native-keymap` with `'node-gyp' is not recognized`. The `node-gyp` bundled with npm 12.4.0 was exposed through a local shim in the session scratch directory.
2. **`msvs_version=2022` in `.npmrc` vs. VS Build Tools 2026.** Only VS 18 (2026) Build Tools is installed. The build was run with `npm_config_msvs_version=2026`; `.npmrc` was not changed.
3. **pnpm 10.33.4 launcher stall.** With Node 26, the project-delegated pnpm 10.33.4 stalled during linking (no CPU/IO activity) on repeated runs. The final install was completed with the global pnpm 12.10.1 using `npm_config_manage_package_manager_versions=false` and `pnpm install --frozen-lockfile`. The lockfile was reported up to date and passed pnpm 12's supply-chain policy check.
4. **`native-keymap` Spectre requirement.** `native-keymap@3.3.9` sets `SpectreMitigation: 'Spectre'` in its `binding.gyp`; MSBuild failed with `MSB8040` because the VS Build Tools installation lacks Spectre-mitigated libraries. `ced` and `keytar` rebuilt; `native-keymap` could not. For this local validation only, the `SpectreMitigation` block was removed from the installed `node_modules` copy of `binding.gyp` (not committed) and `electron-rebuild -f --only native-keymap` succeeded. On a normal development machine, install the MSVC Spectre-mitigated libraries or use VS 2022 Build Tools with that component; do not treat the local workaround as a production configuration.
5. **Vitest worker timeout on Node 26.** The default `forks` and `threads` pools timed out waiting for worker startup. Running targeted specs with `--pool=vmThreads` worked. CI targets Node 22/24; Node 26 is outside the upstream CI matrix.
6. **Packaged app automation.** Playwright cannot attach to the packaged executable because the Electron fuse `enableNodeCliInspectArguments` is disabled (upstream behavior). The packaged app was therefore validated by direct launch (window title, profile and logs).

The postinstall steps that did not run after the native rebuild failure were executed manually with the same scripts: `pnpm tsx scripts/minify-locales.ts` and `pnpm --filter @muyajs/core build:types`.

## 5. Identity configuration

| Setting                         | Value                                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Product name                    | Markdown Core                                                                                                     |
| Windows executable              | `MarkdownCore.exe`                                                                                                |
| Application ID / AppUserModelID | `com.markdowncore.app`                                                                                            |
| npm package (desktop)           | `markdown-core` (root: `markdown-core-monorepo`)                                                                  |
| Default user data (Windows)     | `%APPDATA%\Markdown Core`                                                                                         |
| Development user data           | `%APPDATA%\markdown-core-dev`                                                                                     |
| Portable data folder            | `markdown-core-user-data`                                                                                         |
| Keytar service name             | `markdown-core`                                                                                                   |
| File association ProgId         | `MarkdownCore.Document`                                                                                           |
| Update feed                     | None; `publish: null`, no `app-update.yml` generated                                                              |
| Artifacts                       | `markdown-core-win-${arch}-${version}.${ext}`, `...-setup.${ext}`, `markdown-core-mac-*`, `markdown-core-linux-*` |

Identity changes in source:

- `src/main/config.ts`: `APP_NAME`, `APP_ID`, Markdown Core repository placeholder.
- `src/main/index.ts`: app user model ID and crash reporter product name; crash reporter starts after the environment user-data path is applied.
- `src/main/app/paths.ts`: default user data directory is `<appData>/Markdown Core`.
- `src/main/exceptionHandler.ts`: crash reporter metadata.
- `src/main/cli/index.ts`: dev profile `markdown-core-dev`, portable folder `markdown-core-user-data`, CLI usage/version strings.
- `src/main/dataCenter/index.ts` + `schema.json`: keytar service name and descriptions.
- `src/main/menu/actions/marktext.ts`: update checks require a Markdown Core `resources/app-update.yml`; otherwise a “not configured” notice is emitted and no feed is contacted.
- `src/main/menu/templates/help.ts`: project links point to the Markdown Core repository placeholder; MarkText social/sponsor links removed.
- `src/main/windows/editor.ts`, `src/renderer/index.html`, `about`, `titleBar`, `windowTitle`: product name in UI and crash message.
- All locale files: product brand strings updated to Markdown Core; unused `followUs`/`support` keys removed.
- `packages/desktop/electron-builder.yml`, `packages/desktop/build/windows/installer.nsh`, `packages/desktop/package.json`, root `package.json`, `scripts/postinstall.ts`, `.github/workflows/muya-lint.yml`: package identity, filters, artifacts, NSIS ProgId/executable/uninstall directory.

Attribution preserved in `LICENSE`, `README.md`, `THIRD_PARTY_NOTICES.md`, and the About dialog copyright text.

## 6. Files modified and created

Modified (tracked): see `git diff --stat` — 40 tracked files covering workspace metadata, build/packaging identity, main/renderer identity, updater guard, translations, schema, tests, and postinstall filter.

Created:

- `ROADMAP.md`
- `THIRD_PARTY_NOTICES.md`
- `docs/ARCHITECTURE.md`
- `docs/tasks/ETAPA-00.md`

README.md, AGENTS.md and LICENSE were adapted in place.

## 7. Dependencies and licenses

- Production dependencies are installed from the official lockfile; no dependency was added, removed or upgraded.
- `pnpm run validate-licenses` passed:
  MIT 46, Apache-2.0 4, ISC 3, BSD-3-Clause 3, MIT* 1, (ISC AND Apache-2.0) 1, (MPL-2.0 OR Apache-2.0) 1, BSD-2-Clause 1, BlueOak-1.0.0 1, (MIT AND Zlib) 1.
- `THIRD_PARTY_NOTICES.md` lists 62 production packages (desktop + Muya) with license texts, generated from the installed tree.

## 8. Validation results

| Check                                                   | Result                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile` (lockfile check)       | Lockfile up to date; **completed with pnpm 12.10.1 workaround** (see section 4)                                                                                                                                                                               |
| `pnpm run typecheck`                                    | Passed                                                                                                                                                                                                                                                        |
| ESLint on changed source files                          | No issues                                                                                                                                                                                                                                                     |
| Targeted unit tests (`--pool=vmThreads`)                | 7 files, 123 passed, 1 skipped (Windows-only skip in `cli-parser.spec.ts`)                                                                                                                                                                                    |
| Locale minification/validation                          | 14 locales, 809 keys, all present and referenced                                                                                                                                                                                                              |
| `pnpm run build:unpack`                                 | Passed: main 1,123 kB, preload 49 kB, renderer bundle built                                                                                                                                                                                                   |
| `electron-builder --win --x64 --dir --publish never`    | Passed: `MarkdownCore.exe`; no `app-update.yml`                                                                                                                                                                                                               |
| Dev mode (`pnpm run dev -- --remoteDebuggingPort 9333`) | Electron launched with `%APPDATA%\markdown-core-dev`; renderer/GPU/utility processes created; main log initialized                                                                                                                                            |
| Built app smoke (isolated profile)                      | Opened small.md, rendered heading/paragraph/code block, edited paragraph, saved to disk, title `small.md - Markdown Core`; large.md (196 KB) opened and rendered; Crashpad created inside the isolated profile, default `%APPDATA%\Markdown Core` not created |
| Packaged app launch                                     | `MarkdownCore.exe` created 5 processes, window title `packaged.md - Markdown Core`, profile/log created, exited cleanly                                                                                                                                       |
| Original MarkText profile (`%APPDATA%\marktext`)        | Unchanged: 72 files, SHA-256 snapshot identical before/after                                                                                                                                                                                                  |

The two e2e title expectations were updated to “Markdown Core”; E2E suites were not run because only identity strings changed and the packaged app cannot be attached to via Playwright (fuse).

## 9. Initial performance metrics

Measured on the built development bundle with isolated profiles (cold profile per run, `app.getAppMetrics()`):

| Metric                                        | Small document (~57 B) | Large document (~196 KB, 1,200 sections) |
| --------------------------------------------- | ---------------------- | ---------------------------------------- |
| Launch to window                              | 618 ms                 | 379 ms                                   |
| Launch to editor ready                        | 1,010 ms               | 3,654 ms                                 |
| Processes                                     | 4                      | 4                                        |
| Total working set (sum of Electron processes) | ~434 MiB               | ~1,113 MiB                               |

Build sizes:

| Artifact                                         | Size      |
| ------------------------------------------------ | --------- |
| `packages/desktop/out` (bundled app code/assets) | 26.17 MB  |
| `dist/win-unpacked` (packaged app, unpacked)     | 498.97 MB |
| `resources/app.asar`                             | 179.80 MB |
| `MarkdownCore.exe`                               | 249.80 MB |

These are baseline values for future optimization; the large-document memory/time values show a clear optimization target.

## 10. Issues and limitations observed

- Windows toolchain prerequisites: `node-gyp` PATH, VS 2022/2026 selection, and Spectre-mitigated MSVC libraries for `native-keymap` (see section 4). The native-keymap workaround is local-only and must be resolved properly before packaging on this machine.
- Node 26 is newer than the tested CI matrix (Node 22/24); pnpm 10 launcher and Vitest worker pools showed environment issues.
- `native-keymap` is imported at startup; its loader has internal fallbacks, but a missing binary should be treated as a build failure.
- Security audit notes for future work: `mt::shell::open-external`/`open-path` IPC handlers do not enforce a scheme/path allowlist in main; no explicit `session.setPermissionRequestHandler`; `webSecurity` is disabled only in dev; CSP allows `img-src *` and inline styles.
- PlantUML defaults to a remote server; offline operation requires a local option.
- Portuguese UI is generic `pt`; there is no dedicated `pt-BR` locale yet.
- Upstream branding assets (logo, icons, website/docs translations) remain unchanged; visual identity is deferred.
- CI workflows (`build.yml`, `release.yml`) still use upstream artifact names and are not adapted beyond the broken filter update in `muya-lint.yml`.
- No Git commit was created and no installer was built, per Stage 00 instructions.

## 11. Recommendations for Stage 01

1. Establish a supported Windows build baseline: document/install the MSVC Spectre-mitigated libraries (or adjust the native-keymap build patch with an explicit security decision) and pin a validated Node LTS (22/24) plus pnpm `10.33.4` in CI and developer docs.
2. Decide the Stage 01 UX scope based on reusable upstream pieces:
   - whole-document Markdown copy (`muya.getMarkdown()` + clipboard IPC);
   - line-number default for code blocks (`codeBlockLineNumbers`);
   - code-block header/copy polish;
   - automatic language detection for unlabeled fences;
   - theme architecture for independent code colors (Prism theme tokens).
3. Define own update feed and release identity before adding installers; keep `publish` disabled until the repository/release channel exists.
4. Add PT-BR/EN-US decisions (dedicated `pt-BR` locale vs. mapping) and review Muya UI locales.
5. Investigate large-document performance (196 KB → ~3.7 s and ~1.1 GiB working set) and startup memory as early baseline-driven optimizations.
6. Harden IPC shell handlers and permission handling; decide offline behavior for PlantUML and uploaders.
7. Commit Stage 00 after owner approval; do not begin Stage 01 automatically.
