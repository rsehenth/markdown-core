# Post-1.2.0 Performance Audit and Document Icon

Status: homologated by the owner and committed locally on `release/1.2.0-sanitized`, on top of `b4787f65`. This report describes the state before the 1.3.0 release, which includes these changes; see the [1.3.0 release report](RELEASE-1.3.0.md).

## Homologation

- On December 24, 2026 the owner homologated the audit build (`dist/homologation-audit`) and the new document icon. The update notice, the clearer panel button, heading insertion from the index and the path bar had been homologated before.
- The final review below found and fixed one defect introduced by this audit. On December 25, 2026 the owner homologated the corrected build (`dist/homologation-audit-r2`), after confirming that switching tabs and restoring the position work.
- The items under [Not tested](#not-tested) were not part of the homologation and remain open.

## Final review

**Defect found: the source position drifted in documents with long wrapped lines.** CodeMirror only estimates the height of lines it has not drawn, and the position was applied once, before they were measured. In a 2,400-line document, returning to a tab landed 2 to 3 lines too high and kept drifting at each visit, a jump with Go to Line landed 156 px off, and reopening the application landed 4 lines too high. The build before the audit did not do this. Text, selection and files were never affected, and documents without wrapped lines were not either, which is why the earlier tests passed.

**Fix**: every path that depends on a line (tab switch, restart, Go to Line, bookmarks, history, outline, reload from disk, and changes of width, font or wrapping) now goes through one function, `settleSourceScroll`, which scrolls, lets CodeMirror measure and repeats until the target stops moving.

| Check on the packaged builds                   | Before the audit              | First audit build | Corrected build |
| ---------------------------------------------- | ----------------------------- | ----------------- | --------------- |
| Return to line 1210 (first, second visit)      | 1210, 1210                    | 1208, 1207        | **1210, 1210**  |
| Return to lines 2000 and 700 in two other tabs | 2000, 700                     | 1997, 698         | **2000, 700**   |
| Reopen the application at line 1500            | 1500                          | 1496              | **1500**        |
| Enter and leave focus reading                  | stays                         | stays             | stays           |
| Edit two tabs and save                         | only the typed letter differs | same              | same            |
| Third tab, not edited                          | byte-identical                | same              | same            |
| Undo after switching tabs                      | stays in its own document     | same              | same            |

A new Playwright test covers tabs, reload from disk and restart with wrapped lines. It fails without the fix (1208 instead of 1210) and passes with it. Two unit tests cover the function itself. One old unit assertion required CodeMirror not to scroll by itself; it now requires the opposite, because that is the new design.

**Homologated work**: compared with a copy taken before the audit, no line of the update notice is missing, and 22 of its 24 tracked files are identical. The other two, `ROADMAP.md` and `app.vue`, only gained audit changes. The files of the panel button, heading insertion and path bar are identical to `b4787f65`, except `sourceCode.vue` and `app.vue`, whose homologated parts were not changed.

**Tests after the fix** (selected by path and listed first, with the simulated clipboard where copying is involved):

- Playwright: 61 tests in 15 files on tabs, recovery, source view, outline, navigation, logs, presets, the update notice, heading insertion, the path bar and the panel button. 60 passed. The path bar test failed because its pointer rested on the New button, whose tooltip covered the tab it clicked next. It fails the same way on the build before the audit. The test now moves the pointer away, with every assertion unchanged, and passed twice.
- Vitest: 83 tests in 6 files on the source view, navigation, view state, associations and updater. Type checking and ESLint: no errors.
- Packaged build: the nine encoding and line-ending cases gave the same result as before.
- Speed and memory were kept, over 3 launches each (2 for the 100,000-line log): large document 2,365 ms, 606 MiB and 72 ms per key; 10,000-line text 768 ms and 247 MiB; 100,000-line log about 970 ms, 463 MiB and 66 ms per key.

## Scope and method

- Windows 11 x64, one machine, no virtual machine. Node.js 24.24.0, pnpm 10.33.4, Electron 45.8.2.
- The tables measure the first audit build. The corrected build was rechecked separately (see Final review).
- **Before**: the unpacked build of the homologated tree, including the update notice. **After**: the same tree plus the changes below. Both are packaged builds.
- Every launch used a new disposable profile and fictitious documents. The two builds alternated run by run, and the order flipped at every repetition, after one discarded launch of each.
- Repetitions: 6 for the empty window and the small document, 4 for the others, 2 for the 100,000-line log.
- _Ready_ is the time from starting the process to the first drawn paragraph or line. _Memory_ is the sum of the private working set of every application process (`Win32_PerfRawData_PerfProc_Process.WorkingSetPrivate`), 2.5 s after the document appears. _Keystroke_ is the time from the key event to the following painted frame, over 20 keys. _Scroll_ is the 95th percentile frame time while scrolling 300 px per frame for 2 to 3 s.
- Tables show medians, with minimum and maximum in brackets. A result counts as a gain only when the two ranges do not overlap.

## Results

| Document                       | Ready (ms) before      | after                   | Memory (MiB) before | after             | Keystroke (ms) before | after          |
| ------------------------------ | ---------------------- | ----------------------- | ------------------- | ----------------- | --------------------- | -------------- |
| Empty window                   | 778 [711–815]          | 743 [689–871]           | 192 [189–195]       | 182 [181–186]     | –                     | –              |
| Small                          | 893 [762–964]          | 797 [699–905]           | 202 [199–203]       | 187 [186–189]     | 8.4 [7.8–9.8]         | 6.0 [5.1–8.1]  |
| Large, 925 KiB, 2,000 headings | 5,742 [5,535–5,972]    | **2,677** [2,478–2,786] | 1,343 [1,341–1,351] | **608** [605–609] | 290 [272–297]         | **75** [73–85] |
| 1,400 code blocks              | 2,083 [1,892–2,332]    | **1,229** [1,138–1,366] | 650 [638–651]       | **309** [308–314] | 97 [95–99]            | **27** [25–28] |
| 12 tables of 50 rows           | 1,488 [1,428–1,626]    | **993** [986–1,035]     | 568 [567–571]       | **262** [258–263] | 62 [59–64]            | **17** [16–18] |
| 20 Mermaid diagrams            | 868 [834–900]          | 784 [780–883]           | 378 [378–380]       | **262** [260–263] | 17 [16–17]            | **7** [6–8]    |
| Text, 10,000 lines             | 1,933 [1,798–2,013]    | **758** [736–970]       | 937 [870–944]       | **249** [247–250] | 59 [54–66]            | **10** [10–11] |
| Log, 10,000 lines              | 1,864 [1,731–2,222]    | **837** [705–938]       | 902 [838–902]       | **234** [228–283] | 53 [50–65]            | **8** [7–9]    |
| Log, 100,000 lines             | 13,070 [12,404–13,736] | **1,014** [956–1,072]   | 5,055 [4,997–5,113] | **466** [455–476] | 773 [745–800]         | **68** [68–69] |

Startup of the empty window and of the small document did not change measurably, nor did the time until the diagrams document is ready.

| Log Analysis (ms)                       | 10,000 lines before | after             | 100,000 lines before | after             |
| --------------------------------------- | ------------------- | ----------------- | -------------------- | ----------------- |
| Open                                    | 282 [252–289]       | **57** [55–61]    | 2,989 [2,883–3,095]  | **245** [239–250] |
| Filter one level                        | 11.6 [10.8–13.6]    | **7.9** [6.5–9.4] | 73 [57–89]           | **14** [13–15]    |
| Remove the filter                       | 11.2 [10.7–13.0]    | 10.4 [7.8–13.8]   | 72 [58–85]           | **17** [16–18]    |
| Search, without the 150 ms typing delay | 22.6 [18.9–23.5]    | 18.5 [13.0–22.4]  | 142 [80–203]         | **28** [28–29]    |
| Close                                   | 115 [109–130]       | **13** [11–16]    | 1,294                | **11**            |

Scrolling was already smooth in most documents and did not change. It improved with 1,400 code blocks (102 → 21 ms) and in the 100,000-line log view (155 → 86 ms). In the large document it is equivalent (32 → 29 ms, overlapping ranges).

## Confirmed problems and fixes

1. **The source view drew every line.** `viewportMargin: Infinity` put 50,677 nodes in the page for a 10,000-line file. CodeMirror now scrolls itself and draws only the visible lines (868 nodes). This accounts for the text and log results. The outline, reading anchors, session restore, focus progress and wheel scrolling over the side margins follow the new scroller.
2. **One focus-reading rule restyled the whole document on every key.** `.mu-container:not(:has(…)) > *`, added during the 1.2.0 qualification, invalidated 157,092 elements for one keystroke in the large document. The same dimming now uses one inherited custom property. Removing that rule alone in a running window cut the keystroke from 368 to 86 ms.
3. **Parsing large documents was quadratic.** `marked` passes the `start` hook of block extensions the rest of the document for every paragraph, and the blockquote, math and footnote hooks searched all of it (about 1.6 s of the profile of the large document). They now stop at the first blank line, which ends the paragraph anyway.
4. **Startup styles were applied after the document was drawn.** The document was laid out twice, and the source view measured its lines in the wrong font, so a restored position could be off by up to 139 px. Isolated on the code document: 850 → 677 ms of blocking work and 20 MiB less. No effect on the small document.
5. **Local test output could be packaged.** `test-results` and the test configuration files entered `app.asar` when they existed in the working copy. They are now excluded. The local 1.2.0 folder inspected held only the two configuration files.

Tried and dropped: loading the settings pages on demand (664 against 668 ms and equal memory over 8 pairs, so it was reverted) and CSS containment on code blocks (no scroll gain).

## Checked without finding a defect

- **Repeated opening and closing**: 28 cycles of four large documents in one window. DOM nodes (25,679) and listeners (3,996) stay constant after the first cycle, so documents do not accumulate. The JavaScript heap still rises slowly, from 34.8 to 38.8 MiB. Heap snapshots 12 cycles apart show 1.9 MiB more, of which 83% is compiled code kept by V8 and most of the rest is Chromium's own bookkeeping; no document, editor or listener is among the main growth. The renderer's private memory went from 124 to 187 MiB, mostly in the first 8 cycles, and does not return to its initial value after the tabs close. The previous build behaves the same way.
- **Document integrity**: LF, CRLF, UTF-8 with BOM, UTF-16 LE and files without a final newline. Opening and saving untouched files changed no byte, and typing one letter changed only that letter. An external change reached a clean document. A file with mixed line endings asks before it is normalized, as in 1.2.0.
- **Electron configuration**: context isolation, sandbox, no Node integration, denied permissions and window opening, content security policy, ASAR integrity and disabled Node options. No change needed.
- **Dependencies**: the production audit still reports 2 high and 8 moderate advisories, the same totals as [Stage 11G](ETAPA-11G.md), and its reasons still apply. The full audit (11 high, 34 moderate, 2 low) adds only website and development tooling. No dependency was changed.

## Proposals not implemented

- Deferred by the owner to a future stage: `app.asar` has 156 MB, of which 141 MB are `node_modules`. Much of that is renderer code already bundled in `out` (Mermaid, Element Plus, Vega, Cytoscape). Shipping only what the main process loads would shrink the download. It changes packaging for every platform, so it needs approval and its own qualification. The effect on startup was not measured.
- Very large tables, and the blocks revealed during a fast scroll of a very large document, still cost a full layout. Drawing only the visible blocks would be a broad change in Muya.

## Document icon

- White sheet, folded corner and the official mark as a small stamp, modeled with Sculta 0.5.0. `build/icons/md.sculta` is the 256 px model. The 16, 20 and 24 px versions use a larger stamp aligned to whole pixels.
- `md.ico` holds 16, 20, 24, 32, 40, 48, 64, 96, 128 and 256 px. `md.svg` and `md.icns` show the same design. The application icon is unchanged.
- Markdown, text and configuration files now use it. Before, only Markdown files had a document icon and the others showed the application logo. The icon belongs to the Markdown Core ProgIDs, so only files that open with Markdown Core show it. `UserChoice` is never written.
- **Existing installations**: an installer upgrade rewrites the icon entries and keeps the selected extensions. Extensions registered from Preferences live in the user's own registry keys; press Register there once to update text and configuration files. Windows may show a cached icon until the next sign-in.
- **Checked** in Explorer (dark theme) at 16, 48, 96 and 256 px, through a disposable extension and ProgID that were removed afterwards. The light theme was checked only as an image, because the owner's theme was not changed.

## Validation

- Playwright, selected by path and listed first, with simulated clipboard where relevant: 24 tests on source view, outline and external reload; 22 passed and 1 already marked `fixme` on logs, navigation, layouts, presets, focus, updates and source input; 80 on session recovery, unsaved changes, window geometry, tabs and outline.
- Six of the first 24 failed at first, for four reasons. Two were the late-style and scroll-anchoring defects, now fixed. The other two were in the tests, which read the old scroll container or matched CodeMirror's hidden measuring copy; the selectors were corrected without loosening the assertions.
- Vitest: 1,766 Muya parser and state tests, and the desktop specs for the source view, navigation, view state, associations and updater. `source-code-image-action.spec.ts` already failed on `b4787f65` because it did not provide the layout store; its harness was fixed.
- Type checking and ESLint on the changed files: no errors.

## Not tested

- Linux, macOS, Windows 10, Windows on ARM, and screen readers. The source view now exposes only the visible lines to assistive technology, as CodeMirror 5 does by default.
- An NSIS installer with the new icon entries. No installer was built.
- The complete desktop and Playwright suites.
- Every item in the roadmap's [open validation issue](../../ROADMAP.md#open-validation-issue) remains open. None was investigated here.
