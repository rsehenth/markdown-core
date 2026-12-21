# Stage 02 — Smart Syntax Engine

Status: **complete, approved by the owner** (commit `1e557a59`). Stage 03 has not started.

Base commit: `17b1a74741e290d26c25e410d7cd8986fde1380e`. Environment: Windows 11, Node `24.24.0`, pnpm `10.33.4`. No dependency was added, removed or upgraded; `pnpm-lock.yaml` is unchanged.

## 1. Detection architecture

- Deterministic, offline heuristics in `packages/muya/src/utils/languageDetection/index.ts`. No network calls, no external APIs and no telemetry.
- Structured formats are validated where it matters: JSON goes through `JSON.parse`; JSONC is accepted only after comments and trailing commas are removed and the result parses; XML/HTML requires tag structure; SQL requires a statement verb plus SQL keywords; Dockerfile requires instruction lines; diffs require patch headers or hunks.
- Other languages are scored by weighted evidence (keywords, declarations, syntax shapes). A lightweight candidate pass selects only relevant languages per block, then scores those candidates. The best score must reach 0.60 and beat the runner-up by 0.10; otherwise the block stays Plain Text.
- Analysis is bounded: the sample is capped at 256 KiB (64 KiB prefix + 16 KiB suffix). Detection results are LRU-cached for 512 distinct inputs.
- `CodeLanguageDetectionScheduler` (`utils/languageDetection/scheduler.ts`) runs only for visible blocks using a shared `IntersectionObserver` with a 200 px root margin. Typing is debounced by 250 ms; initial file-open detection is deferred; work runs in idle callbacks (`requestIdleCallback` with a 200 ms timeout, or `setTimeout(0)`), at most 8 blocks per slice. Offscreen blocks are analyzed when scrolled into view.
- The scheduler keeps automatic results in DOM/block state only. It never edits the Markdown source, the info string or the document model.
- The existing PrismJS loader and lazy grammar chunks remain the only highlighting engine. The explicit info string always takes priority; automatic detection is skipped for labeled blocks. Clearing an explicit language re-enables detection.
- Highlight.js was evaluated only as a possible detection source and rejected: a second highlighter would duplicate bundle size and grammar maintenance, while local heuristics reuse the existing Prism infrastructure and stay deterministic and offline.

## 2. Supported languages

Detection maps to Prism grammars/aliases; display labels are friendly names:

| Group | Languages (Prism language id) |
| --- | --- |
| Structured data | JSON (`json`), JSONC (`json5`), YAML (`yaml`), TOML (`toml`), XML (`xml` → markup), INI (`ini`) |
| Web / styles | HTML (`html` → markup), CSS (`css`), SCSS (`scss`), JavaScript (`javascript`), TypeScript (`typescript`) |
| Systems / general-purpose | Python (`python`), C (`c`), C++ (`cpp`), C# (`csharp`), Java (`java`), Rust (`rust`), Go (`go`) |
| Automation / ops | PowerShell (`powershell`), Bash/Shell (`bash`), Batch/CMD (`batch`), Dockerfile (`docker`), Diff/patch (`diff`) |
| Query / backend / markup | SQL (`sql`), PHP (`php`) |

Explicitly declared Prism languages remain available through the existing language input and picker.

## 3. Ambiguous and small blocks

- Empty blocks and snippets shorter than 8 trimmed characters are never classified.
- Ambiguous shapes (for example a single `key: value`, `a = 1` or brace-looking text that is not valid JSON/JSONC) fall back to Plain Text.
- Very large blocks use the bounded sample; if a reliable classification cannot be made from the sample, the block remains Plain Text.
- Ambiguous/plain blocks have no automatic header and no extra DOM; their content stays plain and editable.
- Manual selection: the auto-detected label is a keyboard-focusable button. Clicking/activating it focuses the existing editable language input (with the existing Prism search picker) so the user can set an explicit language. An explicit language hides the auto indicator permanently until cleared.

## 4. Code block changes

- Header strip for fenced blocks with an explicit or auto-detected language. It shows the declared language (existing editable input) or a compact `Language · Auto` label for detected languages.
- A discreet auto indicator (`data-detected-language` on the `<pre>` plus the header label) and accessible label/title. No source modification occurs.
- Line numbers remain enabled by default and are drawn in the left gutter. Non-wrapped blocks render numbers in a single cached text node per block.
- Wrapped blocks use per-line span gutters with measurement limited to visible blocks and batched in one animation frame.
- Syntax highlighting keeps Prism token classes for keywords, strings, numbers, comments, properties and operators, using the existing theme Prism palettes.
- Per-block copy button remains in the header; copy-all remains in the top bar. Both copy raw code/document text only (no gutter numbers, no auto label).
- Horizontal scrolling remains the default; line wrapping is controlled by the existing `wrapCodeBlocks` preference.
- Language header, copy button, line numbers and selection/edit/copy behavior work without changing Markdown serialization.

## 5. Cause of the line-number cost

The Stage 01 gutter created one `<span>` per code line for every block and observed every code element with its own `ResizeObserver`. On the first layout, every observer called `repositionLineNumberSpans()`, which walked text nodes with a `TreeWalker` and called `Range.getBoundingClientRect()` for every logical line, forcing layout repeatedly across all blocks (1,400 blocks in the stress document). In addition, `CodeBlock.create()` scheduled a `requestAnimationFrame(() => lastContentInDescendant().update())` just to seed the gutter, re-running Prism highlighting for unlabeled/unknown-language blocks, and loaded declared grammars could re-render once more because `_renderedGrammar` started undefined. The combination produced thousands of spans, forced synchronous layout work and duplicate highlighting at startup.

## 6. Optimizations implemented

- Non-wrapped gutters use one text node per block with a cached number string (`lineNumbersText` cache, 256 entries up to 2,000 lines); no per-line elements and no measurement or observers for the default mode.
- Wrapped gutters use a single shared `LineNumberLayoutManager` per Muya instance: one `IntersectionObserver` and one `ResizeObserver`, visible-block-only measurement, read/write batching in one animation frame, and no per-block observer.
- Removed the startup rAF full re-render in `CodeBlock.create()`; the gutter is seeded synchronously with `refreshLineNumbers()`. `_renderedGrammar` is initialized from the initial language so already-loaded declared grammars are not highlighted twice.
- Replaced CSS `:has()` hot-path selectors for headers/line numbers with explicit classes (`mu-has-code-header`, `mu-line-numbers`).
- Auto labels/padding are created only for detected or declared languages; plain/ambiguous blocks have no header DOM. This removed 1,400 extra label/header nodes from the stress document.
- Detection is visible-only, cached, debounced and idle-sliced; it is not rerun for unchanged text.
- Line-number span creation still happens for wrapped blocks, but only visible blocks are measured; document integrity, selection, editing, copy and wrapping are preserved.

## 7. Performance before and after

Methodology: same machine, isolated profile per launch, interleaved builds with alternating order, same test documents and same measurement script. Time is launch (`_electron.launch`) to editor rendered (marker + expected code blocks, two animation frames). Memory is the sum of Electron process working sets 5 s after ready. Medians are shown; stress line-numbers-on uses 4 interleaved launches per build, stress line-numbers-off 3, others 2–3. Stage 01 historical numbers in `ROADMAP.md` used another document/method and are not directly comparable.

| Scenario (document, blocks) | Build | Ready (median) | Memory (median) | Detection to visible highlighted |
| --- | --- | ---: | ---: | ---: |
| Small (~0.1 KiB, 0) | Base `17b1a747` | 0.84 s | 433 MiB | n/a |
| | Stage 02 | 0.82 s | 431 MiB | n/a |
| README (~0.5 KiB, 4) | Base | 0.87 s | 444 MiB | n/a |
| | Stage 02 | 0.88 s | 443 MiB | 4 ms |
| Technical report (~7.2 KiB, 30) | Base | 0.94 s | 467 MiB | n/a |
| | Stage 02 | 0.94 s | 466 MiB | 4 ms |
| Stress (~220.5 KiB, 1,400), line numbers ON | Base | 6.50 s (6.08–8.26) | 1,095 MiB (1,089–1,109) | n/a |
| | Stage 02 | 4.61 s (4.34–4.73) | 956 MiB (953–957) | 120 ms |
| Stress, line numbers OFF | Base | 2.97 s | 919 MiB | n/a |
| | Stage 02 | 2.91 s | 914 MiB | 119 ms |
| Huge single block (~178.6 KiB, 8,000 lines) | Base | 3.40 s | 563 MiB | n/a |
| | Stage 02 | 1.20 s | 594 MiB | 9 ms |

Summary on the stress document with line numbers ON: ready time improved by **1.89 s (29%)** and memory by **139 MiB (13%)** versus the base commit, with line numbers still on by default. The remaining cost of line numbers versus disabled on Stage 02 is about **+1.70 s and +42 MiB**; the base cost was **+3.53 s and +176 MiB**, so the regression was reduced by roughly half in time and three quarters in memory. The huge single block also benefits substantially from single-node gutters (3.40 s → 1.20 s); its +31 MiB is due to the generated Prism token DOM for the 8,000-line block.

Additional measurements:

- Scripted typing into the first stress-document code block (`// edit` + two frames): Base 2,186 ms; Stage 02 2,014 ms (no responsiveness regression).
- Detection cost on the stress document: 120 ms to visibly detect and highlight the visible blocks; disabling detection gave 5.48 s / 948 MiB versus 4.61 s / 956 MiB in overlapping run-to-run variance, so no measurable startup penalty was observed (detection is visible-only and cached).
- Edit/copy/selection integrity checked after detection; `getMarkdown()` and the file on disk remain byte-identical.
- Build size: base `main` 1,128.70 kB, `preload` 49.25 kB, renderer `index` 7,093.94 kB; Stage 02 `main` 1,124.01 kB, `preload` 48.60 kB, renderer `index` 7,110.66 kB (+16.7 kB renderer).

## 8. Contrast and accessibility results

A static audit (`packages/desktop/test/unit/specs/theme-contrast.spec.ts`) parses all 32 theme CSS files plus the default light tokens and checks:

- small interface/body text tokens (`editorColor*`, sidebar, float, button, code block, line numbers) against their surfaces at ≥ 4.5:1;
- interactive icon tokens at ≥ 3:1;
- UI accent tokens (`--mc-ui-accent`, `--mc-accent-strong`) at ≥ 4.5:1;
- primary button and notification text pairings.

Before this stage, **32 of 33 theme cases** failed at least one small-text or icon target. After adjusting only failing theme tokens, adding `--mc-ui-accent`/`--mc-accent-strong`/`--mc-line-number-color`, and updating UI control rules (focus rings, checkboxes, sliders, active states, tooltips, notifications, low-opacity small labels), **all 33 cases pass**. Theme backgrounds, syntax palettes and overall palettes were preserved; all 33 bundled themes remain selectable.

Ulysses before → after (measured on its own theme surfaces):

| Pair | Before | After |
| --- | ---: | ---: |
| Body text `editorColor` / editor background | 2.89:1 | 4.53:1 |
| Sidebar text `sideBarColor` / sidebar background | 2.44:1 | 4.54:1 |
| Sidebar secondary `sideBarTextColor` / sidebar | 1.75:1 | 4.54:1 |
| Tooltip text `floatFontColor` / tooltip background | 3.06:1 | 4.54:1 |
| Button font / button background | 3.06:1 | 5.02:1 (adjusted font pair) |
| Accent `themeColor` / editor background | 3.49:1 | 4.55:1 via `--mc-ui-accent` |
| Code line numbers / code background | n/a (new token) | 4.51:1 |

Notification info/warning/error backgrounds were darkened to keep white text above 4.5:1, and the primary notification background uses the contrast-safe theme accent. Ulysses screenshots are in `docs/assets/etapa-02/03-ulysses.png`.

## 9. Tests executed

All checks below were run on the final working tree with Node `24.24.0` / pnpm `10.33.4`.

| Check | Result |
| --- | --- |
| `pnpm run typecheck` (Muya types + `vue-tsc`) | Passed |
| Muya `tsc --noEmit` | Passed |
| ESLint on changed Muya files | Passed (0 errors) |
| Stylelint on `packages/muya/src/assets/styles/blockSyntax.css` | Passed |
| ESLint on changed desktop TS/Vue files | Passed (0 errors, 0 warnings) |
| Muya targeted Vitest (8 files: detection heuristics 31, detection integration 9, gutter 14, line-number helpers 15, language-change render 6, copy 7, locale refresh 5, read-only 28) | 115 passed |
| Desktop targeted Vitest (6 files: theme contrast 36, preference search 7, preference file sync 6, locale validation 76, empty-state contrast 4, editor theme style 15) | 144 passed |
| Playwright targeted E2E (4 specs: `code-block-typing`, `code-block-wrap`, `themes`, `reading-mode`) | 31 passed |
| `pnpm run build:unpack` | Passed (main 1,124.01 kB, preload 48.60 kB, renderer 7,110.66 kB) |
| Scripted Electron smoke (final build, isolated profile) | Passed: 9 unlabeled languages detected and highlighted; explicit `js` overrides JSON-shaped content; ambiguous/empty blocks stay plain with no header; Markdown unchanged; file on disk unchanged; block copy = raw code; copy all = document; wrap toggles text/span gutters live; detection preference toggles live; clicking the auto label activates the language input |
| Benchmark | 5 documents, 28 launches total across base and Stage 02; results in section 7 |

The full unit, Muya conformance, full E2E suites, installer packaging and CI-equivalent multi-platform builds were not run (out of scope; targeted policy).

## 10. Screenshots

Directory: `docs/assets/etapa-02/`.

| File | Shows |
| --- | --- |
| `01-languages-light.png` | Light theme, auto-detected JSON, TypeScript, Python, YAML and SQL headers, line numbers, per-block copy button |
| `02-languages-dark.png` | Dark theme, same code-heavy document |
| `03-ulysses.png` | Ulysses theme with corrected contrast |

The UI language in the screenshots is Portuguese because the test profile inherited the system locale; the project documentation remains English.

## 11. Dependencies and licenses

- No dependency was added, removed or upgraded. `pnpm-lock.yaml` is unchanged.
- Highlight.js was evaluated but not adopted; no new license notices are required.
- Existing PrismJS, Muya, Vue and Electron licenses remain as recorded in `THIRD_PARTY_NOTICES.md`.

## 12. Remaining limitations

- Heuristic detection is intentionally conservative: some valid code in short or ambiguous blocks remains Plain Text; PHP without `<?php` and TOML/INI edge cases can be ambiguous. JSON/JSONC get structural validation; other formats use scored evidence.
- Detection runs for visible blocks and on scroll; offscreen blocks are not analyzed until they enter the viewport (by design, for startup performance). Very large blocks use a bounded sample.
- Line numbers are still enabled by default and still add about +1.70 s / +42 MiB on the 1,400-block stress document compared with line numbers disabled (already reduced from +3.53 s / +176 MiB). Wrapped blocks use spans and visible-only measurement; no DOM virtualisation was introduced because Muya expects editable DOM for selection, editing and copy.
- Huge single blocks are highlighted using Prism tokens, which costs extra memory (~31 MiB on the 178 KiB test block) while opening much faster.
- Contrast checks cover the 33 bundled themes and UI control tokens; custom CSS/user themes and disabled controls are not automatically audited. The independent interface/document/code theme architecture remains reserved for a later authorized stage (Stage 04).
- New detached UI strings were translated in the 14 locales (machine-written beyond English/Portuguese) and were not natively reviewed.
- macOS, Linux, screen readers and HiDPI scaling were not tested; no installer or release was built, and no commit or push was made.

Approved by the owner.
