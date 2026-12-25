<p align="center">
  <img src="docs/assets/readme/banner.svg" alt="Markdown Core logo beside a stylized technical document with numbered code lines and status labels" width="100%">
</p>

<h1 align="center">Markdown Core</h1>

<p align="center">
  <strong>A modern Markdown editor and reader built for technical documents.</strong>
</p>

<p align="center">
  A free, open-source desktop app for documentation, code, logs and reports.<br>
  It works on your own files, on your own computer.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2dd4bf" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20x64-0078D6" alt="Platforms: Windows and Linux x64">
  <img src="https://img.shields.io/badge/app%20UI-EN%20%7C%20PT--BR-152238" alt="Application interface in English and Brazilian Portuguese">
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

Markdown Core opens a Markdown file as a readable document and lets you edit it in place. It is built for the text developers and technical writers handle every day: READMEs, design notes, build reports, log excerpts and configuration files.

Markdown Core builds on the visual editor from [MarkText](https://github.com/marktext/marktext). It adds workspace controls for switching between documents, focused technical reading and log analysis. Version 1.3.0 opens large documents and logs faster, inserts headings from the table of contents and can announce new versions.

## Key features

**Code that is easy to read**

- Syntax highlighting for fenced code blocks.
- Automatic language detection for code blocks without a language label, done offline.
- Line numbers in fenced code blocks, Source mode and plain-text files. View options include line guides, spacing, word wrap and active-line highlighting.
- A copy button on every code block, plus **Copy all** to copy the whole document as Markdown (`Ctrl+Shift+A`).

**Three ways to work**

- **Reading**, **Editing** and **Source** modes, one click apart in the top bar.
- Rich Markdown editing with CommonMark and GitHub Flavored Markdown: tables, task lists, KaTeX math and Mermaid diagrams.
- File-type icons, folder hints on same-named tabs and the full path in a bar at the bottom. Insert headings from the table of contents. Use the collapsible formatting panel to edit Markdown and adjust document appearance.
- Choose Document, Wide, Technical Editor or Focus layouts independently of mode. Reading presets adjust typography, and Focus Reading shows progress while hiding surrounding panels.
- Bookmark passages, resume at the last reading position, jump by heading or logical line, and search open documents including unsaved edits.

**Built for reports and logs**

- In Reading mode, status words such as `PASS`, `WARNING` and `ERROR` are color-coded in tables, lists, status lines and log blocks, in English and Portuguese. Your file is not changed, and you can turn this off.
- Open Log Analysis to filter by level, search and jump to matches, and copy or export filtered records. It recognizes plain, pipe-delimited, key-value and JSON-line logs.

**Make it yours**

- Choose interface, document and code themes independently, or keep them linked.
- The Welcome Board shows your current settings on first launch, after installation or reinstallation with NSIS or DEB, and after a version change. Updates include a **What’s New** step. Reopen the board from **Help → Welcome Guide** at any time.
- The English welcome document walks through layouts, formatting, reading presets, bookmarks and Log Analysis. Open a fresh copy through the Welcome Board's **Quick guide**.

**Everyday files**

- Open and edit plain-text and configuration files: `.txt`, `.text`, `.log`, `.ini`, `.cfg` and `.conf`.
- Optional Windows file associations. Only `.md` is selected by default, and Windows stays in control of your default app.
- Print, or export to HTML and PDF. More formats are available if [Pandoc](https://pandoc.org/) is installed.

## Screenshots

**Analyzing a service log** with severity filters, original line numbers and linked stack trace lines.

<img src="docs/assets/readme/report-dark.png" alt="Log Analysis in dark mode with severity counters and filters, search, numbered records and a stack trace">

**Editing documentation** with a document outline, the formatting panel and the Technical reading preset.

<img src="docs/assets/readme/guide-light.png" alt="Light theme with document tabs, a table of contents, a full-path bar and the Technical preset selected in the formatting panel">

**Reviewing what’s new** when a profile opens in version 1.3.0 for the first time.

<img src="docs/assets/readme/welcome-board.png" alt="Welcome Board showing what is new in version 1.3.0 over a restored document">

## Download and installation

Markdown Core 1.3.0 targets Windows x64 and Linux x64 for stable distribution. macOS remains experimental. Published builds are available on [GitHub Releases](https://github.com/rsehenth/markdown-core/releases).

### Windows x64

| Distribution            | File name                                      | Best for                                          | Settings are stored in                                                                                |
| ----------------------- | ---------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Installer**           | `markdown-core-win-x64-<version>-setup.exe`    | Regular use, with shortcuts and file associations | `%APPDATA%\Markdown Core`                                                                             |
| **Portable executable** | `markdown-core-win-x64-<version>-portable.exe` | Running without installing                        | `markdown-core-user-data` beside the executable                                                       |
| **ZIP archive**         | `markdown-core-win-x64-<version>.zip`          | Unpacking to a folder of your choice              | `%APPDATA%\Markdown Core`, or a `markdown-core-user-data` folder you create beside `MarkdownCore.exe` |

Windows 11 x64 is the primary tested Windows target. Windows 10 and Windows on ARM remain unqualified. The executables ship without Authenticode, so SmartScreen may warn you before the first run.

### Linux x64

| Distribution | File name                                    | How to run                                                                                 |
| ------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **AppImage** | `markdown-core-linux-x64-<version>.AppImage` | Make it executable and run it. The Chromium sandbox requires unprivileged user namespaces. |
| **DEB**      | `markdown-core-linux-x64-<version>.deb`      | Open it with your system package installer. The package adds desktop and MIME entries.     |

Linux stores preferences in `$XDG_CONFIG_HOME/Markdown Core` or `~/.config/Markdown Core`. The 1.2.0 and 1.3.0 qualifications cover package integrity and contents. Functional evidence comes from the 1.1.0 qualification on Ubuntu 26.04.1 under WSLg.

### Experimental macOS

Experimental DMG and ZIP builds target Apple Silicon and Intel and are kept separate from the stable release. GitHub runners tested ad-hoc signed packages. Physical Mac validation, Developer ID signing and Apple notarization remain pending. Production update checks are disabled on macOS. See the [qualification report](docs/tasks/ETAPA-10D.md).

Markdown Core can be installed alongside MarkText. The two do not share settings or update servers.

## Security and privacy

- **Offline first.** Reading and editing need no internet connection, no account and no telemetry.
- **Network features are opt-in.** Automatic update checks, remote images and online PlantUML rendering are off until you turn them on.
- **Signed update manifests.** The app verifies the Windows or Linux manifest against its embedded public key. The Windows manifest format is shared by versions 1.0.0 through 1.3.0.
- **Verified downloads.** An update must match the signed size and SHA-256 before handoff. Windows can start the verified NSIS installer after confirmation. Windows portable and ZIP, Linux AppImage and DEB updates use manual replacement or installation.
- **No Authenticode.** The manifest signature protects updates made through the app. It does not give the Windows executables a publisher identity, which is why SmartScreen may warn you.

## Build from source

The project uses **Node.js 24.24.0** and **pnpm 10.33.4**. Windows native builds also need Python 3 and Visual Studio Build Tools (2022 or 2026) with the MSVC x64/x86 toolset, a Windows SDK and the **C++ Spectre-mitigated libraries**. The [Stage 10A report](docs/tasks/ETAPA-10A.md) lists the Linux prerequisites.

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

**Lucas Sehnem**: Markdown Core project owner and developer ([@rsehenth](https://github.com/rsehenth))

Markdown Core is derived from [MarkText](https://github.com/marktext/marktext) `v0.24.0`, created by Luo Ran and the MarkText contributors, and has since been developed and enhanced independently. It is not affiliated with or endorsed by the MarkText project.

Copyright (c) 2017-present Luo Ran<br>
Copyright (c) 2018-present MarkText Contributors<br>
Copyright (c) 2026-present Markdown Core Contributors

Released under the [MIT License](LICENSE).
