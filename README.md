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
  <img src="https://img.shields.io/badge/platform-Windows%20x64-0078D6" alt="Platform: Windows x64">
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

It is derived from [MarkText](https://github.com/marktext/marktext) and keeps its visual editing engine, then adds clearer code blocks, a reading mode that highlights status words, independent themes and a more compact interface. It is a document editor, not an IDE.

## Key features

**Code that is easy to read**

- Syntax highlighting for fenced code blocks.
- Automatic language detection for code blocks without a language label, done offline.
- Line numbers on code blocks, and in Source mode.
- A copy button on every code block, plus **Copy all** to copy the whole document as Markdown (`Ctrl+Shift+A`).

**Three ways to work**

- **Reading**, **Editing** and **Source** modes, one click apart in the top bar.
- Rich Markdown editing with CommonMark and GitHub Flavored Markdown: tables, task lists, KaTeX math and Mermaid diagrams.

**Built for reports and logs**

- In Reading mode, status words such as `PASS`, `WARNING` and `ERROR` are color-coded in tables, lists, status lines and log blocks, in English and Portuguese. Your file is not changed, and you can turn this off.

**Make it yours**

- Choose interface, document and code themes independently, or keep them linked.
- A welcome guide covers appearance, editing preferences and file associations after installation and after updates. You can skip it and reopen it from **Help**.

**Everyday files**

- Open and edit plain-text and configuration files: `.txt`, `.text`, `.log`, `.ini`, `.cfg` and `.conf`.
- Optional Windows file associations. Only `.md` is selected by default, and Windows stays in control of your default app.
- Print, or export to HTML and PDF. More formats are available if [Pandoc](https://pandoc.org/) is installed.

## Screenshots

**Reading a technical report** with syntax highlighting, line numbers and status colors.

<img src="docs/assets/readme/report-dark.png" alt="Dark theme in Reading mode: a build report with PASS, WARNING and FAIL in color, a highlighted log block and a numbered TypeScript code block">

**Editing documentation** in the light theme.

<img src="docs/assets/readme/guide-light.png" alt="Light theme in Editing mode: an API guide with a table of contents, a table of endpoints, a shell command and a checklist">

**Setting up on first launch.**

<img src="docs/assets/readme/welcome-board.png" alt="Welcome guide on the Appearance step, offering Light, Dark and system themes and a code theme preview">

## Download and installation

Downloads are published on the [GitHub Releases page](https://github.com/rsehenth/markdown-core/releases). If no release is listed there yet, you can [build from source](#build-from-source).

| Distribution | File name | Best for | Settings are stored in |
| --- | --- | --- | --- |
| **Installer** | `markdown-core-win-x64-<version>-setup.exe` | Regular use, with shortcuts and file associations | `%APPDATA%\Markdown Core` |
| **Portable executable** | `markdown-core-win-x64-<version>-portable.exe` | Running without installing | `markdown-core-user-data` beside the executable |
| **ZIP archive** | `markdown-core-win-x64-<version>.zip` | Unpacking to a folder of your choice | `%APPDATA%\Markdown Core`, or a `markdown-core-user-data` folder you create beside `MarkdownCore.exe` |

The executables are not signed with Authenticode, so Windows SmartScreen may warn you before the first run. Download only from the official releases page.

### Compatibility

| Platform | Status |
| --- | --- |
| Windows 11 x64 | Primary platform. The app is built and run on Windows 11. An earlier 1.0.0 release candidate was installed on a Windows 11 Home test virtual machine; the final packages have not been installed on a separate test machine. |
| Windows 10 x64 | Intended target, **not tested**. |
| Windows on ARM, macOS, Linux | **Not tested**, and no builds are provided. |

Markdown Core can be installed alongside MarkText. The two do not share settings or update servers.

## Security and privacy

- **Offline first.** Reading and editing need no internet connection, no account and no telemetry.
- **Network features are opt-in.** Automatic update checks, remote images and online PlantUML rendering are off until you turn them on.
- **Signed update manifests.** Each release describes its files in a manifest signed with ECDSA P-256 and SHA-256. The app checks that signature against a public key built into it.
- **Verified downloads.** A downloaded update must match the size and SHA-256 hash in the signed manifest before the app offers it to you. The installer can then be started after you confirm; portable and ZIP updates are replaced by hand.
- **No Authenticode.** The manifest signature protects updates made through the app. It does not give the Windows executables a publisher identity, which is why SmartScreen may warn you.

## Build from source

The project uses **Node.js 24.24.0** and **pnpm 10.33.4**. Native modules also need Python 3 and Visual Studio Build Tools (2022 or 2026) with the MSVC x64/x86 toolset, a Windows SDK and the **C++ Spectre-mitigated libraries**.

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
