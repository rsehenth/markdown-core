# Markdown Core Changelog

Markdown Core is derived from MarkText v0.24.0. Prior releases are documented in the
[historical MarkText changelog](packages/website/content/docs/CHANGELOG.md).

## 1.1.0 (in development)

- Linux x64 distribution: portable AppImage and DEB packages (`markdown-core-linux-x64-1.1.0.AppImage` and `.deb`) with desktop entry, Markdown Core icon and `text/markdown`, `text/plain` and `text/x-log` MIME associations.
- Linux file associations are read-only in Settings and the welcome guide; Markdown Core does not change the desktop's default applications. Document opening from `file://` URIs and a second process uses the existing single-instance flow.
- The welcome guide opens after each installation, reinstallation and update, showing the current settings. Windows portable/ZIP, DEB and AppImage copies show it on first run and after a version change (the DEB writes a fresh installation id on every install or upgrade; AppImage follows the application version).
- Updates add a "What's New" step. Secure in-app updates remain Windows-only until Stage 10C; Linux packages show manual update guidance.
- Native modules `ced`, `keytar` and `native-keymap` were rebuilt and loaded on Linux for Electron 45.
- The AppImage `AppRun` never disables the Chromium sandbox automatically; if unprivileged user namespaces are unavailable it exits with a clear error message instead of passing `--no-sandbox`.
- Linux homologation was performed only on WSL Ubuntu 26.04 with WSLg; compatibility with other Linux distributions and graphical environments is not declared.
- macOS preparation, not yet built or tested on a Mac: Apple Silicon and Intel DMG/ZIP configuration with ad-hoc signing, all supported document types declared without taking over default applications, per-architecture native rebuild, portable mode disabled on macOS, and a manual build workflow. The packages are not notarized and in-app updates stay disabled.
- Fixed: a profile that already had preferences never saw the guide.
- Fixed: the Linux editor window now loads its icon from the application's static directory instead of the current working directory.

## 1.0.0

Initial stable release for Windows x64.

### Editing and reading

- Switch between Reading, Editing, and Source modes from the toolbar. Copy the whole document as Markdown or copy individual code blocks.
- Read fenced code with line numbers and offline language detection for unlabeled blocks. Set the interface, document, and code themes independently.
- Read technical reports with color-coded status words in tables and logs. Improve responsiveness for large tables, log files, and documents with many code blocks.
- Edit Markdown, plain text, and common configuration files. Print from the toolbar. A skippable first-run guide introduces appearance, editing, and file associations.

### Windows and updates

- Choose an installer, a portable executable, or a ZIP archive. Windows controls the default app for optional file associations.
- Opt in to automatic update checks. Markdown Core verifies the signed update manifest and package integrity before offering an update. Portable and ZIP updates use manual replacement.
- The Windows executables ship without Authenticode. Windows SmartScreen may show a publisher warning.

### Qualification and open items

- Windows 10 compatibility remains unqualified. Windows 11 virtual-machine installation and uninstall observations cover an earlier candidate. The final packages were inspected, and the unpacked definitive build was smoke-tested. Clean installation, upgrade, uninstall, and end-to-end update of the final packages on a separate test system remain unverified. See the [Stage 08C](docs/tasks/ETAPA-08C.md) and [Stage 08D](docs/tasks/ETAPA-08D.md) reports.
- The historical `multi-folder-sidebar` E2E timeout after `SIGKILL` remains open on Windows. The test does not reach its restore-after-restart assertions. See the [roadmap](ROADMAP.md#required-before-the-first-stable-release).
- The bundled [third-party notices](THIRD_PARTY_NOTICES.md) still list `electron-updater`. It was removed from the release lockfile before the build. The extra notice is a documentation issue in the approved 1.0.0 packages.
