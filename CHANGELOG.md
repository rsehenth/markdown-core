# Markdown Core Changelog

Markdown Core is derived from MarkText v0.24.0. Prior releases are documented in the
[historical MarkText changelog](packages/website/content/docs/CHANGELOG.md).

## 1.1.0

- The stable Windows x64 and Linux x64 packages share one reviewed build snapshot. Both platform manifests carry verified production signatures. See the [qualification report](docs/tasks/ETAPA-10D.md).
- Linux x64 distribution: portable AppImage and DEB packages (`markdown-core-linux-x64-1.1.0.AppImage` and `.deb`) with desktop entry, Markdown Core icon and `text/markdown`, `text/plain` and `text/x-log` MIME associations.
- Linux file associations are read-only in Settings and the welcome guide; Markdown Core does not change the desktop's default applications. Document opening from `file://` URIs and a second process uses the existing single-instance flow.
- The welcome guide opens after each installation, reinstallation and update, showing the current settings. NSIS and DEB write a fresh installation ID on every successful installation. Portable, ZIP and AppImage copies follow first run and version changes.
- Updates add a "What's New" step. Settings shows the platform, architecture, distribution, available version, signed release notes and download integrity. New update labels and instructions are translated in all 14 bundled locales. Background checks remain opt-in.
- Windows x64 keeps the signed update format used by 1.0.0 and the existing installer, portable and ZIP flows. Linux x64 verifies the matching AppImage or DEB against signed metadata. For DEB, Settings directs the user to quit through the normal save flow before opening the verified package with the system installer.
- Native modules `ced`, `keytar` and `native-keymap` were rebuilt and loaded on Linux for Electron 45.
- The AppImage `AppRun` never disables the Chromium sandbox automatically; if unprivileged user namespaces are unavailable it exits with a clear error message instead of passing `--no-sandbox`.
- Windows qualification focused on Windows 11 x64. Windows 10 and Windows on ARM remain unqualified. Linux testing covered Ubuntu 26.04.1 under WSLg. Physical Linux systems and other distributions remain unqualified.
- Experimental macOS builds use separate Apple Silicon and Intel DMG and ZIP packages with ad-hoc signatures and document type declarations that preserve default applications. Both architectures passed runner checks. These packages remain separate from the stable release. Physical Mac validation, Developer ID signing and notarization are pending, and the production updater is disabled.
- Fixed the Welcome Board for profiles with existing preferences. The English demonstration document remains available from Help, with shortcuts in the Quick Guide.
- Fixed Linux editor window icon loading by resolving the icon from the application’s static directory.
- Fixed an intermittent Windows shutdown failure after saving a modified document. Session and recovery metadata writes retry transient file locks before closing the session.
- Updated only Vega-Embed’s semver dependency to 7.8.6 to address [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6).

## 1.0.0

Initial stable release for Windows x64.

### Editing and reading

- Switch between Reading, Editing, and Source modes from the toolbar. Copy the whole document as Markdown or copy individual code blocks.
- Read fenced code with line numbers and offline language detection for unlabeled blocks. Set the interface, document, and code themes independently.
- Read technical reports with color-coded status words in tables and logs. Improve responsiveness for large tables, log files, and documents with many code blocks.
- Edit Markdown, plain text, and common configuration files. Print from the toolbar. A skippable first-run guide introduces appearance, editing, and file associations.

### Windows and updates

- Choose an installer, a portable executable, or a ZIP archive. Windows controls the default app for optional file associations.
- Opt in to automatic update checks. Markdown Core verifies the signed manifest before offering an update and checks the downloaded package before handoff. Portable and ZIP updates use manual replacement.
- The Windows executables ship without Authenticode. Windows SmartScreen may show a publisher warning.

### Qualification and open items

- Windows 10 compatibility remains unqualified. Windows 11 virtual-machine installation and uninstall observations cover an earlier candidate. The final packages were inspected, and the unpacked definitive build was smoke-tested. Clean installation, upgrade, uninstall, and end-to-end update of the final packages on a separate test system remain unverified. See the [Stage 08C](docs/tasks/ETAPA-08C.md) and [Stage 08D](docs/tasks/ETAPA-08D.md) reports.
- The historical `multi-folder-sidebar` E2E timeout after `SIGKILL` remains open on Windows. The test does not reach its restore-after-restart assertions. See the [roadmap](ROADMAP.md#required-before-the-first-stable-release).
- The bundled [third-party notices](THIRD_PARTY_NOTICES.md) still list `electron-updater`. It was removed from the release lockfile before the build. The extra notice is a documentation issue in the approved 1.0.0 packages.
