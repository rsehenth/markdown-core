# Markdown Core Changelog

Markdown Core is derived from MarkText v0.24.0. Prior releases are documented in the
[historical MarkText changelog](packages/website/content/docs/CHANGELOG.md).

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
