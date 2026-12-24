# Stage 11G — Final Release Qualification

## Source and scope

- Markdown Core 1.2.0, Editor Experience Edition. Stage 11F closed with owner authorization to begin Stage 11G.
- `dev/1.2.0` advanced from `427e9b9c` to `b1d35fd0` by fast-forward. Its ancestry retains Stages 11A through 11F. The release branch is based on public 1.1.0 (`9b155507`).
- Windows x64 is the functional test platform. Linux x64 is in scope for builds and package inspection. The 1.1.0 WSLg results remain the latest Linux functional evidence. macOS remains experimental, with production update offers disabled.
- Node.js 24.24.0 and pnpm 10.33.4 are used for qualification. The lockfile pins Electron 45.8.2 and the existing native module and packaging inputs.

## Qualification coverage

[11A](ETAPA-11A.md) and [11B](ETAPA-11B.md) cover tabs, breadcrumb, layouts, logical line numbers and visual guides. [11C](ETAPA-11C.md) and [11D](ETAPA-11D.md) cover formatting, presets and focus reading. [11E](ETAPA-11E.md) and [11F](ETAPA-11F.md) cover anchored navigation, bookmarks and log analysis.

The Windows qualification targets the combined behavior of these tools, including relaunch, preference persistence, window layouts, session recovery and unsaved documents. Fixtures and profiles are disposable, and clipboard-dependent assertions use the existing test doubles.

The Welcome Board introduces the 1.2.0 features in all 14 interface languages. NSIS and DEB use installation markers for reinstallation. Portable, ZIP and AppImage use the first-run and version-change rules. The bundled English demonstration is created with exclusive file creation. Reopening it through the board provides a fresh untitled copy.

## Dependency and updater review

The workspace production audit reported zero critical findings, two high findings and eight moderate findings. The advisory ranges are reviewed against actual app call sites and packaging:

| Dependency | Result |
| --- | --- |
| `parse5` | High advisory [GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84) comes from the website's HTML parser. The website is outside desktop distribution. |
| `es-toolkit` | High advisory [GHSA-mc5p-3gj7-h877](https://github.com/advisories/GHSA-mc5p-3gj7-h877) names `compat/template`. Mermaid's runtime imports use `clone`, `isEmpty`, `memoize` and `merge`. The audit found no call to the affected API in the desktop rendering path. |
| `minimatch` | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) concern glob patterns and escaping. The desktop matches local sidebar exclusion preferences and does not call `minimatch.escape()`. Deliberately costly patterns in local settings remain a denial-of-service risk. |
| `axios` | [GHSA-26pv-57r2-4g6r](https://github.com/advisories/GHSA-26pv-57r2-4g6r) requires a slash-only base URL with `allowAbsoluteUrls: false`. The desktop instance sets neither option. |
| `semver`, `terser` | The reported `semver` path is under the build-time Electron downloader. The existing Vega-Embed override already uses the patched runtime version. The Terser advisory concerns input source maps in tooling. |
| `next` | Three moderate advisories apply to the website, outside desktop distribution. |

Review date is 2026-12-24. Package changes are deferred given the runtime reachability and local-input boundaries above. Reassess when updating the affected dependencies or expanding their app call sites.

The Windows manifest uses schema 1 for three x64 distributions. The Linux manifest uses schema 2 for AppImage and DEB. The release uses the existing production public key and the existing ECDSA P-256/SHA-256 verifier.

## Owner homologation

Review the five package files and both unsigned manifests together with their size and SHA-256 inventory. The local handoff is under `dist/stage-11g/release/`. Use disposable Windows profiles for installer, reinstall and upgrade checks. Review the [release manual](../RELEASE-MANUAL.html) for the owner-controlled signing and publication steps.
