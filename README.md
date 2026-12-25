<p align="center">
  <img src="docs/assets/readme/banner.svg" alt="Markdown Core logo beside a stylized technical document with numbered code lines and status labels" width="100%">
</p>

<h1 align="center">Markdown Core</h1>

<p align="center">
<strong>A modern Markdown editor and reader for technical documents.</strong>
</p>

<p align="center">
A free, open-source desktop app for documentation, code, logs and reports.<br>
It works on your own files, on your own computer.
</p>

<p align="center">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2dd4bf" alt="MIT license"></a>
<img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20x64-0078D6" alt="Platforms: Windows x64 and Linux x64">
<img src="https://img.shields.io/badge/interface-14%20languages-152238" alt="Application interface in 14 languages">
</p>

<p align="center">
<a href="#download-and-installation"><strong>Download</strong></a> ·
<a href="#key-features">Features</a> ·
<a href="#screenshots">Screenshots</a> ·
<a href="#security-and-privacy">Security</a> ·
<a href="#build-from-source">Build</a> ·
<a href="#roadmap-and-contributions">Contribute</a>
</p>

---

## Overview

Markdown Core opens Markdown files as readable documents and lets you edit them in place. It is built for developers and technical writers who work every day with READMEs, design notes, build reports, log excerpts and configuration files.

It builds on the visual editor from [MarkText](https://github.com/marktext/marktext) and adds tools for switching between documents, reading technical content with focus, and analyzing logs. Version 1.3.0 also inserts headings from the table of contents and can announce new versions when you turn update checks on.

Large documents, text files and logs open faster and use less memory than in earlier versions. Measurements from one Windows 11 machine are in the [post-1.2.0 audit](docs/tasks/AUDIT-POST-1.2.0.md); they are not guarantees for other hardware or files.

## Key features

**Editing and reading**

- **Three modes:** Reading, Editing and Source, one click apart in the top bar.
- **Markdown** with CommonMark and GitHub Flavored Markdown, including tables, task lists, KaTeX math and Mermaid diagrams.
- **Code blocks** with syntax highlighting, line numbers and offline language detection for blocks without a label. Each block has a copy button, and **Copy all** (`Ctrl+Shift+A`) copies the whole document as Markdown.
- **Formatting panel**, opened from the button at the top right of the title bar, with text, paragraph and insert tools and appearance settings. It highlights the formatting at the cursor and disables commands that do not apply there.
- **Headings from the outline:** the **+** button beside the table of contents inserts an H1–H6 heading at the cursor.

**Workspace and navigation**

- **Tabs** with file-type icons and folder hints for files that share a name, with keyboard navigation.
- **Full path bar** at the bottom of the window.
- **Layouts:** Document, Wide, Technical Editor and Focus, chosen separately from the mode.
- **Bookmarks** per document, managed from the Navigation menu in the status bar.
- **Back and Forward** between headings, search results, bookmarks and Go to Line steps (`Alt+Left` and `Alt+Right`).
- **Search open documents** across every open tab, including unsaved changes, without scanning the disk.
- **Reopen where you stopped:** documents return to the last reading position. You can turn this off in Preferences > General.

**Reading and focus**

- **Reading presets:** Comfortable, Compact, Extended reading and Technical. Custom keeps your own settings.
- **Focus reading** hides tabs, panels and the status bar, shows reading progress, and exits with `Esc`.
- **Colored status words:** `PASS`, `WARNING` and `ERROR` are colored in Reading mode, in tables, lists and log blocks, in English and Portuguese. Your file is not changed, and you can turn this off.
- **Optional line guides**, word wrap and active-line highlight in Source mode and text files.

**Logs and technical reports**

- **Log Analysis**, from the View menu, the status bar or the command palette: counters and filters for ERROR, WARN, INFO and DEBUG, search, next and previous occurrence, and original line numbers.
- Stack traces stay with the message they belong to.
- Recognizes plain, pipe-delimited, `level=` or `severity=` key-value and JSON-line logs.
- Copy or export only the filtered records. The file itself is not changed.

**Appearance and everyday files**

- **Themes:** interface, document and code themes can be chosen independently or kept linked.
- **Update notice:** when automatic update checks are on, a notice announces a new version, with **View details** and **Dismiss**. Checks are off by default, and nothing is downloaded or installed without your click.
- **Welcome Board** shows the current settings after installation, reinstallation and updates. Reopen it from **Help → Welcome Guide**.
- **Plain-text and configuration files** (`.txt`, `.text`, `.log`, `.ini`, `.cfg` and `.conf`) open in an editor with line numbers. Log Analysis works on them too.
- **Document icon:** on Windows, Markdown, text and configuration files associated with Markdown Core show a new document icon.
- **Optional Windows file associations.** Only `.md` is selected by default, and Windows stays in control of the default app.
- **Print**, or export to HTML and PDF. More formats are available if [Pandoc](https://pandoc.org/) is installed.

## Screenshots

These screenshots come from Markdown Core 1.3.0, with fictional documents and a disposable profile.

**Editing with tabs, outline and formatting panel.** Light theme, folder hints on same-named tabs, the table of contents and the Document layout.

<img src="docs/assets/readme/editing-light.png" alt="Markdown Core in light theme with four document tabs, a table of contents on the left, a formatting panel on the right and a Markdown document in the centre">

**Focus reading with the Technical preset.** Dark theme, colored `PASS` and `WARNING` statuses, and the reading progress indicator.

<img src="docs/assets/readme/focus-reading-dark.png" alt="Focus reading in dark theme with the Technical preset, a configuration table, a checklist and colored PASS and WARNING statuses">

**Log Analysis.** Severity filters for `ERROR` and `WARN`, original line numbers, and a stack trace kept with its error message.

<img src="docs/assets/readme/log-analysis-light.png" alt="Log Analysis in light theme showing ERROR and WARN records with original line numbers and their stack traces">

## Download and installation

Markdown Core 1.3.0 is the stable release for Windows x64 and Linux x64. macOS builds are experimental and are not part of the stable release. Downloads are on [GitHub Releases](https://github.com/rsehenth/markdown-core/releases).

### Windows x64

| Distribution            | File name                                      | Best for                                     | Settings stored in                                                                                    |
| ----------------------- | ---------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Installer**           | `markdown-core-win-x64-<version>-setup.exe`    | Regular use, shortcuts and file associations | `%APPDATA%\Markdown Core`                                                                             |
| **Portable executable** | `markdown-core-win-x64-<version>-portable.exe` | Running without installing                   | `markdown-core-user-data` beside the executable                                                       |
| **ZIP archive**         | `markdown-core-win-x64-<version>.zip`          | Unpacking into a folder of your choice       | `%APPDATA%\Markdown Core`, or a `markdown-core-user-data` folder you create beside `MarkdownCore.exe` |

Windows 11 x64 is the primary tested Windows target. Windows 10 and Windows on ARM are not qualified. The Windows executables have no Authenticode signature, so SmartScreen may warn you before the first run.

### Linux x64

| Distribution | File name                                    | How to run                                                                                 |
| ------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **AppImage** | `markdown-core-linux-x64-<version>.AppImage` | Make it executable and run it. The Chromium sandbox requires unprivileged user namespaces. |
| **DEB**      | `markdown-core-linux-x64-<version>.deb`      | Open it with the system package installer. The package adds the desktop and MIME entries.  |

Linux stores preferences in `$XDG_CONFIG_HOME/Markdown Core` or `~/.config/Markdown Core`. The 1.3.0 Linux packages were checked for integrity and contents, but they have **not been run functionally**. Functional evidence comes from the 1.1.0 qualification on Ubuntu 26.04.1 under WSLg.

### Experimental macOS

Experimental DMG and ZIP builds target Apple Silicon and Intel. They are kept separate from the stable release. Physical Mac validation, Developer ID signing and Apple notarization are still pending, and production update checks are disabled on macOS. See the [qualification report](docs/tasks/ETAPA-10D.md).

Markdown Core can be installed alongside MarkText. The two do not share settings or update servers.

### Known limitations in 1.3.0

- A heading inserted in Source mode appears in the table of contents after you return to Editing mode.
- If you associated text or configuration files from Preferences before 1.3.0, press **Register** once to apply the new icon. Windows may show a cached icon until the next sign-in.
- The full list of what was and was not tested is in the [1.3.0 release report](docs/tasks/RELEASE-1.3.0.md).

## Security and privacy

- **Offline first.** Reading and editing need no internet connection, no account and no telemetry.
- **Network features are opt-in.** Automatic update checks, remote images and online PlantUML rendering stay off until you turn them on.
- **Signed update manifests.** The app verifies the Windows or Linux manifest against an embedded public key. The Windows manifest format is shared by versions 1.0.0 through 1.3.0.
- **Verified downloads.** An update must match its signed size and SHA-256 before the app hands it off. Windows can start a verified installer after your confirmation. Portable, ZIP, AppImage and DEB updates use manual replacement or installation.
- **No Authenticode.** The manifest signature protects updates made through the app. It does not give Windows executables a publisher identity, which is why SmartScreen may warn you.

## Build from source

The project uses **Node.js 24.24.0**, the validated version, and **pnpm 10.33.4**. Node.js 22.12+ and 24.x are supported; Node.js 26 is not. Windows native builds also need Python 3 and Visual Studio Build Tools (2022 or 2026) with the MSVC x64/x86 toolset, the Windows SDK and the **C++ Spectre-mitigated libraries**. The [Stage 10A report](docs/tasks/ETAPA-10A.md) lists the Linux prerequisites.

```bash
git clone https://github.com/rsehenth/markdown-core.git
cd markdown-core
pnpm run setup          # frozen-lockfile install and project postinstall
pnpm run dev            # development mode, with a separate user profile
pnpm run typecheck      # TypeScript checks
pnpm run build:unpack   # build without creating an installer
```

See [Architecture](docs/ARCHITECTURE.md) for how the project is organized and the [contributing guide](.github/CONTRIBUTING.md) for code style and testing rules.

## Roadmap and contributions

Bug reports, ideas and pull requests are welcome in the [issue tracker](https://github.com/rsehenth/markdown-core/issues).

- [Roadmap](ROADMAP.md)
- [Contributing guide](.github/CONTRIBUTING.md)
- [Architecture](docs/ARCHITECTURE.md)
- [MIT license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md)

## Developer and credits

**Lucas Sehnem**, Markdown Core project owner and developer ([@rsehenth](https://github.com/rsehenth))

Markdown Core is derived from [MarkText](https://github.com/marktext/marktext) `v0.24.0`, created by Luo Ran and the MarkText contributors, and has since been developed and enhanced independently. It is not affiliated with or endorsed by the MarkText project.

Copyright (c) 2017-present Luo Ran<br>
Copyright (c) 2018-present MarkText Contributors<br>
Copyright (c) 2026-present Markdown Core Contributors

Released under the [MIT License](LICENSE).
