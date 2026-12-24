# Stage 11F — Technical log analysis

Status: implemented with final adjustments on top of `2e83cc57`, awaiting owner homologation. Based on the homologated Stage 11E commit `427e9b9c`. Version number, installers, signatures and publication are unchanged.

## Delivered

- **Log Analysis**, an optional per-tab view for any open text document (LOG, TXT, configuration and Markdown reports). It is never turned on automatically. Toggle it from **View > Log Analysis**, the status-bar View menu, the command palette (`view.log-analysis`, no default shortcut) or, for text and configuration files, a status-bar button.
- **Levels**: FATAL, CRITICAL, ERROR, FAIL, WARN (including WARNING), SUCCESS, PASS, INFO, DEBUG and TRACE, with the Portuguese words the semantic highlighter already knows.
- **Panel**: total and shown line counts, one toggle per level present (counts always describe the whole document), text search combined with the levels, previous/next occurrence, **Go to original line** (restores every line around the current one), **Clear filters** and a button that folds the filter row away.
- **Real line numbers** and document order in every filtered view. The existing line numbers, line guides, wrap, code font, line spacing and active-line settings apply.
- **Log layouts**: a level opening the line (optionally after a date or time), `| ERROR |` fields, `level=` and `severity=` pairs, and JSON lines.
- **External changes**: the view follows the document. See below.
- **Continuation lines** (stack traces, multiline messages, tracebacks) stay with their record through filtering and search.
- **Copy and export**: copy the whole document, copy the filtered results, or export them to a new file in the document's encoding, BOM and line ending. Exporting over the source file is refused. **Copy all** in the title bar is unchanged.
- Strings added in all 14 bundled locales.

## Design

The view is a second, read-only CodeMirror instance that lies over the editor. The editor underneath is not modified or unmounted, so unsaved changes, undo history, cursor and scroll are exactly as before when the mode is left. It draws only the visible rows, unlike the source editor. Neither Muya nor the CodeMirror internals were changed, and no dependency or visual asset was added (official Element Plus icons; Sculta was not required).

- A word is a level only where a record declares it; prose such as "error handling" is never counted.

| Layout | Classified | Deliberately not classified |
| --- | --- | --- |
| Line start | `ERROR x`, `[WARN] x`, `2026-03-01 10:00:00 INFO x`, using `findStatuses(line, 'log')` from `@muyajs/core/utils/semanticStatus` | a word later in a sentence |
| Pipes | After a date or time, a whole field among the first three: `10:00:00 \| api \| ERROR \| x`. Without one, only an upper-case opening field: `\| ERROR \| x` | table rows ending in `\|`, `Use \| ERROR \| to...` |
| `level=`, `severity=` | A line made only of two or more pairs, or a timestamped line with the field first or among other pairs | a lone setting (`level=debug`), `log_level=`, sentences, quoted text |
| JSON line | Top-level string `level` or `severity`, any letter case, optionally after a timestamp | the `message`/`msg` text, nested or numeric levels, pretty-printed JSON |

- `PANIC`, `EMERGENCY` and `ALERT` count as FATAL, only as `level`/`severity` values.
- A record starts at a line with a level, a leading timestamp, or a JSON object carrying `level`, `severity`, `message` or `msg`. Other JSON stays with the record above it as a payload. After a timestamped record every following line belongs to it until the next record or a blank line; otherwise only indented lines and recognizable trace lines do.
- Timestamps (ISO, `dd/mm/yyyy`, time only, syslog month) are highlighted as written. No date or time zone is parsed or inferred.
- Classification runs once per activation and after an external reload, in slices of 5,000 lines, and is cancelled when the view closes. Scrolling never classifies the document again.
- External changes use the existing protection unchanged. A saved tab reloads and the view re-reads it, keeping filters and the line number being read; a selected level that no longer occurs keeps its toggle with a count of zero. A tab with unsaved edits keeps showing them, and only accepting the existing reload prompt replaces them.
- While the view is open, editing, formatting and source-mode commands are blocked in the menus, the command palette and the edit actions; Find, Find Next/Previous and Go to Line act on the view.
- Choosing Reading/Edit/Source, opening the formatting panel, or jumping to a bookmark, history entry or search result leaves the mode so the result is visible. The outline and formatting panel are hidden while it is open, and **Add bookmark** is disabled.

## Validation (Windows 11, Node.js 24.24.0, pnpm 10.33.4)

Final adjustments:

- `pnpm run typecheck` and `pnpm run build:unpack`: passed. ESLint on changed files: no errors; non-null-assertion warnings only.
- `log-analysis.spec.ts`: 15 of 15, including six new tests for pipe, `level=`/`severity=` and JSON layouts, their false positives and record grouping.
- Playwright `e2e.log-analysis`: 4 of 4, two of them new (external changes with and without unsaved edits, and memory). The external-change test also checks the new layouts in the app and that the file on disk is only ever what the test wrote.
- The packaged app was smoke-tested over a local DevTools port with its own portable profile on `structured-formats.log`: ten records classified, no ordinary line, file unchanged.

First delivery (`2e83cc57`), not repeated because the code they cover did not change:

- `vitest related` on the changed files plus the locale spec: 49 files, 441 of 441.
- Playwright regressions `smart-navigation`, `technical-reading` and `status-bar-narrow` (4 tests): passed.
- Impeccable design hook and craft floor, and the MengTo quality gate, on real screenshots. Fixed from that review: the raw IPC prefix in the export error, the inert outline beside the view, and tracebacks coloured as XML because the new editor inherited a default syntax mode.

The full suites were not run. The owner's clipboard was not read or written.

`e2e.log-analysis` covers opt-in activation, counts, combined filters, real line numbers, navigation, mocked clipboard copies, export bytes (BOM and CRLF) with a stubbed save dialog, refusal to export over the source, search, Go to Line, blocked edit actions, collapse, a 560 px window, Focus reading, per-tab state, unsaved edit and undo, dark and One Dark themes, Portuguese, a Markdown report, byte-identical originals and virtualization.

### Performance, 10,000-line log

Medians of three in-app measurements in one run, from the click to the next painted frame.

| Measure | Value |
| --- | --- |
| Turn analysis on (classify and draw) | 173 ms |
| Apply a level filter | 19 ms |
| Restore all lines | 25 ms |
| Turn analysis off | 108 ms |

| Same file | Source view | Log Analysis |
| --- | --- | --- |
| Rows in the DOM | 10,001 | 38 |
| Longest frame while scrolling | 40 ms | 13 ms |

### Memory, 10,000-line log

One run, three on/off cycles, each reading taken after settling and a forced JavaScript collection. Private bytes come from `app.getAppMetrics()`; values are medians in MB.

| Reading | Before first use | Analysis on | Analysis off |
| --- | --- | --- | --- |
| Renderer JavaScript heap | 31.9 | 33.6 | 33.4 |
| Renderer process private bytes | 314.6 | 285.5 | 286.7 |
| All processes private bytes | 522.6 | 494.3 | 492.0 |

On and off differ by less than the spread between cycles (renderer 278.6–289.3 MB on, 282.0–286.8 MB off), so no cost of the mode is measurable at this size and nothing accumulates over three cycles. The higher first reading is memory from loading the file that had not yet been returned. The source editor, which renders all 10,000 lines underneath in every column, dominates the total.

## Deliverables (not committed)

- `dist/win-unpacked/MarkdownCore.exe`: unsigned, no installer, with an empty `markdown-core-user-data` folder beside it so its profile stays apart from an installed copy.
- `dist/stage11f-samples/`: `orders-api.log` (BOM and CRLF, stack trace and traceback), `structured-formats.log` (pipe, `level=`, JSON and ordinary text), `large-10000.log`, `notes.txt` (prose that must not be classified) and `nightly-report.md`.
- `dist/stage11f-screenshots/`: real screenshots of the tests and the packaged build.

## Not validated

- Linux, macOS, right-to-left layout and screen readers.
- A real save dialog and a real clipboard (both replaced in tests), and native menu clicks by hand.
- Deleting or renaming the file while the view is open, binding a shortcut to `view.log-analysis`, and files larger than 10,000 lines.
- Speed and memory of large JSON or `level=` logs; the measurements use the plain layout.

## Known limits

- Syslog and logcat levels are not recognized. Neither are a lone `level=` without a timestamp, numeric JSON levels (pino, bunyan), other key names such as `lvl`, pipe fields after a source name without a timestamp (`api | ERROR | x`), or a pipe field at the very end of a line. Those lines stay visible in the full view and searchable.
- A one-line JSON object with a `level` field is read as a log record even in a configuration file, once the mode is turned on there.
- An upper-case status word opening a sentence (`ERROR handling was reviewed`) is counted.
- Filtering and redrawing are synchronous; only classification is sliced and cancellable.
- Markdown is analyzed as source text, not as the rendered document.
- Exported and copied results use the document's saving line ending, so a file with mixed line endings is normalized in the copy.
- The mode and its filters last for the session and are not restored after a restart.
