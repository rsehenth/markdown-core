# Markdown Core Changelog

Markdown Core is derived from MarkText v0.24.0. Prior releases are documented in the
[historical MarkText changelog](packages/website/content/docs/CHANGELOG.md).

## 1.3.0

- Large documents, text files and logs open faster and use less memory. Source mode and text files now draw only the visible lines, typing in long rendered documents restyles far fewer elements, and large documents parse in linear time. On the measured Windows 11 machine, a 100,000-line log opened in about 1 s instead of 13 s. See the [measurements](docs/tasks/AUDIT-POST-1.2.0.md).
- When automatic update checks are on, a notice announces a new version with **View details** and **Dismiss**. A dismissed version is not announced again. Checks remain off by default, and nothing is downloaded or installed without a click.
- A "+" button beside the table of contents title inserts an H1–H6 heading at the cursor, in Editing and Source modes.
- The full file path moved from the title bar to its own bar at the bottom of the window.
- The formatting panel button now shows a bold "A".
- Markdown, text and configuration files associated with Markdown Core on Windows use a new document icon. The application icon is unchanged, and Windows still controls the default application.
- Changes of width, font or wrapping, reloads and restarts keep the reading place in Source mode, including in documents with long wrapped lines.
- The Welcome Board introduces these changes in all 14 interface languages.

Known limitations: a heading inserted in Source mode appears in the table of contents after returning to Editing mode. If text or configuration files were associated from Preferences, press Register once to apply the new icon to them. Windows may show a cached icon until the next sign-in. See the [release report](docs/tasks/RELEASE-1.3.0.md) for what was not tested.

## 1.2.0 — Editor Experience Edition

- The Welcome Board introduces the 1.2.0 workspace, reading, navigation and log analysis tools in all 14 interface languages. The English demonstration document includes exercises for the new tools.

- New optional Log Analysis view (View menu, status bar or command palette) for logs, text files and technical reports, including pipe-delimited, `level=`/`severity=` and JSON-line logs: level counters and filters, search, occurrence navigation, real line numbers, stack traces kept with their message, and copy or export of the filtered lines. It only changes what is shown.
- Reading positions are now anchored to headings, blocks and logical lines, so preset, font, width and external content changes keep the same place; a safe pixel fallback remains. Session checkpoints store the anchors too, and no document text is kept.
- Bookmarks per document, available from a compact Navigation menu in the status bar: add at the current position, list, jump, rename and remove. They live only in the local profile, have bounded storage and follow the document across rename and Save As.
- Back and Forward navigation between headings, search results, bookmarks, Go to Line and find steps, recorded per window with bounded history (`Alt+Left`/`Alt+Right`, or `Command+[`/`Command+]` on macOS).
- Go to Line for Source mode and text/configuration files, using real logical line numbers from the status bar line count, Edit menu and command palette.
- Find in Open Documents reuses the sidebar search panel with a scope switch: results are grouped by open document with occurrence counts, include unsaved changes, can be cancelled and never scan the disk.
- Copy Section as Markdown and Collapse/Expand Section from the outline context menu. Copied sections follow heading hierarchy, preserve Markdown and include hidden content without UI artifacts.
- Section folding reuses the existing heading fold state, keeps the reading place on outline toggles, reveals folded content for search results, and leaves Setext headings unfolded.
- The outline tracks the current heading while scrolling without moving the list while the user browses it.
- New formatting panel, opened from a button at the top right of the title bar and hidden from its own header. It groups text, paragraph and insert buttons with the appearance and reading settings, stays as you left it, and lies over the document in narrow windows.
- The formatting panel highlights the formatting at the cursor and disables commands that do not apply there.
- Reading presets: Comfortable, Compact, Extended reading and Technical, in the formatting panel, View menu and Preferences > Appearance. Custom returns to your own settings. Paragraph spacing and side margin are now adjustable, and lists stay together when the spacing grows.
- Focus reading: hides tabs, panels and the status bar, shows reading progress, and leaves with Escape.
- Documents reopen where you stopped reading. This can be turned off in Preferences > General.
- Fixed: choosing a code font in the View menu left the font list open.

- The tab bar is visible by default, including with a single document. Hiding it is now one setting for every window, kept when the app starts again or opens a file from the system.
- Tabs show file-type icons, tell same-named files apart by folder and support keyboard navigation (arrows, Home, End, Enter, Space, Delete).
- The title bar shows the full document path, also with the native title bar, and labels documents that were never saved.
- New document layouts: Document, Wide, Technical Editor and Focus, in the status bar and in Preferences. They change presentation only.
- New optional line guides: faint rules under text in rendered Markdown, Source mode and text files.
- Word wrap and the active-line highlight can now be turned off in Source mode and text files.
- A View menu in the status bar groups line guides, line spacing, code font, line numbers, word wrap and active-line highlight.
- Line spacing now also applies to Source mode and text files. The default looks as before.
- Below 760 px wide, the title bar folds middle folders and groups New, Open, Save and Print in one "File actions" button.
- The status bar reads "Not saved to disk", not "Saved", for a document that has no file yet.
- The status bar adapts to narrow windows instead of being cut off; format and line count move into the statistics popover, which also opens with the keyboard.
- Fixed: quick clicks on different side bar files could open an earlier one instead of the last.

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
