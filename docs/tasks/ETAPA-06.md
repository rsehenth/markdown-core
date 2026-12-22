# Stage 06 — Final Performance and Memory Optimization

Status: implementation complete, **awaiting owner approval**. Base commit: `7e2a2723` (approved Stage 05). Nothing has been committed or pushed.

## Summary

- Large tables open in reading mode in time proportional to their size: 500 rows 4.5 s → 0.32 s, 1,000 rows 17.7 s → 0.64 s, 2,000 rows (no result within 30 s before) 1.3 s.
- A 10,000-line log uses about 235 MiB of private working set instead of 496 MiB, and types and switches modes without visible delay.
- On the stress document, mode switches take 0.41–0.43 s instead of 0.71–1.05 s and keystrokes 43–46 ms instead of 54–73 ms.
- Startup, opening time, and the memory of small, ordinary and stress documents are **unchanged**.

## 1. Bottlenecks investigated

| Area                                       | Finding                                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Reading mode on large tables               | Quadratic. Confirmed and fixed.                                                               |
| 800 px look-ahead                          | Did not work. Confirmed and fixed.                                                            |
| 10,000-line logs                           | 241,700 live DOM nodes. Confirmed and fixed.                                                  |
| 2,000-occurrence highlight limit           | Later log levels were left uncolored. Fixed for large logs.                                   |
| Muya internals, per keystroke              | Redundant copies, linear lookups done twice and forced layout. Fixed where it was measurable. |
| Typing in a 2,000-row table                | Native layout of one large automatic-layout table. Not a script cost; see section 8.          |
| CodeMirror and KaTeX in the startup bundle | Too small to justify the complexity; see section 4.                                           |
| Closing a large document                   | No leak: the node count returns to its starting value in both builds.                         |

## 2. Root causes confirmed

1. **Tables.** Every inline render asked for the selected image. `getImageSelection()` resolved the complete selection first, including caret coordinates, which forces layout. Changing the mode repaints every cell, so each cell forced a layout of the whole table: 3.8 s of 4.4 s on 500 rows was spent in `getClientRects`. The same cost was measured on the Stage 04 commit (4.9 s), so neither Stage 05 nor semantic highlighting caused it.
2. **Look-ahead.** The editor scrolls inside its own container. `rootMargin` does not extend the clip of a nested scroll container; `scrollMargin` does. Blocks were therefore highlighted only once visible. The language-detection and line-number observers had the same defect.
3. **Large logs.** One code block was rendered as a single unit, so becoming visible created token elements for every line.
4. **Keystroke cost.** `getMarkdown()` deep-cloned the document before serializing it. The desktop stored a second full clone per keystroke in a `blocks` field that nothing read. `LinkedList.offset`/`find` were built on iterators and `map` was quadratic.
5. **Defect found during the work (present since Stage 02B).** Search matches in an offscreen code block disappeared when the block was scrolled into view and highlighted. Reproduced with a failing test, then fixed.

## 3. Optimizations implemented

- `selection/index.ts`: image lookups return before resolving a text selection, and reading a text selection no longer measures the caret.
- `utils/visibilityGate.ts`, `utils/languageDetection/scheduler.ts`, `utils/codeBlockLineNumbers.ts`: `scrollMargin` added to the existing shared observers. There is still no observer per block.
- `utils/logChunks.ts`, `content/codeBlockContent`: plain-text and log blocks with 1,000 or more line breaks render in 200-line chunks through the same shared gate. A chunk outside the look-ahead returns to plain text unless it holds an end of the selection. The complete text always stays in the DOM, so search, selection and copy see the whole block.
- `editor/semanticHighlights.ts`: ranges are kept per painted element. The 2,000 bound still protects each pass, but applies per chunk in large logs, so every level is colored when it is near the viewport.
- `state/index.ts`: Markdown is serialized from the immutable state without a clone. `utils/stringWidth.ts` has a fast path for printable ASCII.
- `linkedList.ts`: direct node walks and a linear `map`.
- Desktop: removed the unread `blocks` snapshot.

No debounce was introduced: serialization, word count, outline and history still run on every edit, so there is no window in which they are stale.

## 4. Evaluated and rejected

| Option                                              | Reason                                                                                                               |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Lazy-load CodeMirror                                | 1.2–1.5 ms and 0.9 MiB of heap at startup.                                                                           |
| Lazy-load KaTeX                                     | 5.9 ms and 0.7 MiB, in exchange for asynchronous inline rendering.                                                   |
| Return ordinary code blocks to plain text offscreen | Implemented and measured: live nodes 58k → 31k, but private memory unchanged (390.7 vs 389.7 MiB after GC). Removed. |
| Block-level containers for log chunks               | Would change caret behavior at chunk boundaries.                                                                     |
| Debounced `json-change`                             | Risks stale or lost edits, and little script time is left to save.                                                   |
| Incremental serialization cache                     | Small remaining gain for an additional source of inconsistency.                                                      |
| Table virtualization or fixed column layout         | Changes the editing engine or the appearance of tables.                                                              |

## 5. Before and after

Method: same machine, documents and harness; minified production renderer; isolated profile; runs strictly sequential. Each value is one run unless several are shown. "Private" is the sum of private working sets over all processes. Aggregate working set counts shared pages (about 275 MiB) once per process and is **not** exclusive RAM. Memory is taken 2.5 s after opening, without forced GC unless stated. Times include two frames.

### Large tables (5 columns)

| Metric                      | 500 rows               | 1,000 rows      | 2,000 rows                       |
| --------------------------- | ---------------------- | --------------- | -------------------------------- |
| Enter reading mode          | 4,790 / 4,303 → 322 ms | 17,670 → 637 ms | no result within 30 s → 1,293 ms |
| Return to editing           | 4,669 / 4,350 → 384 ms | 21,643 → 727 ms | not measured → 1,486 ms          |
| Keystroke in a cell         | 57 → 45 ms             | 83 → 73 ms      | not measured → 113 ms            |
| Private after opening       | 247 / 245 → 250 MiB    | 320 → 327 MiB   | not measured → 493 MiB           |
| Private after a full scroll | 485 → 406 MiB          | 945 → 533 MiB   | not measured → 897 MiB           |

The 2,000-row baseline was not repeated, to avoid another timeout; the growth from 500 to 1,000 rows extrapolates to about 70 s.

### 10,000-line log (`log` fence)

| Metric                              | Before           | After      |
| ----------------------------------- | ---------------- | ---------- |
| Aggregate working set               | 774 MiB          | 511 MiB    |
| Private                             | 496 MiB          | 235 MiB    |
| Private after GC                    | 375 MiB          | 190 MiB    |
| Private bytes                       | 622 MiB          | 361 MiB    |
| Live DOM nodes                      | 241,700          | 11,400     |
| Keystroke elsewhere in the document | 146 / 141 ms     | 45 ms      |
| Enter reading / return to editing   | 1,132 / 1,366 ms | 76 / 65 ms |
| Private after a full scroll         | 912 / 1,124 MiB  | 363 MiB    |
| Wheel scrolling, p95 / worst frame  | 30 / 252 ms      | 21 / 30 ms |

Wheel figures were taken on the build before the last code-block cleanup, which did not touch log rendering. The same lines in a `text` fence have no Prism tokens, were already cheap, and did not change (private 212 → 214 MiB, reading mode 74 → 73 ms).

### Stress document (1,400 code blocks, 124 KB)

This document is smaller than the 225.6 KiB one used in Stage 02B, so absolute values are not comparable between the two reports.

| Metric                           | Before         | After                     |
| -------------------------------- | -------------- | ------------------------- |
| Ready, median of 6 (interleaved) | 1,288 ms       | 1,244 ms (unchanged)      |
| Keystroke in a paragraph         | 54 / 73 ms     | 46 / 43 ms                |
| Keystroke in a code block        | 48 / 58 ms     | 42 / 44 ms                |
| Enter reading mode               | 714 / 1,031 ms | 431 / 407 ms              |
| Return to editing                | 713 / 1,045 ms | 425 / 412 ms              |
| Private after opening            | 293 / 297 MiB  | 291 / 293 MiB (unchanged) |
| Private after GC                 | 260 / 262 MiB  | 259 / 260 MiB (unchanged) |
| Private after a full scroll      | 538 / 521 MiB  | 587 / 563 MiB             |
| Scroll p95, one page per frame   | 24.7 / 28.1 ms | 27.8 / 29.7 ms            |

The last two rows are slightly worse in these paired runs. Look-ahead now highlights blocks before they are visible, which moves work into the scroll. Earlier baseline runs gave 549–604 MiB and 22.6–26.7 ms, so the memory difference is within run-to-run variation, and the scroll difference is at most a few milliseconds.

### Small document, technical report and startup

| Metric                  | Small                 | Technical report      |
| ----------------------- | --------------------- | --------------------- |
| Time to window (median) | 387 → 398 ms          | 350 → 341 ms          |
| Ready (median)          | 779 → 816 ms (4 runs) | 814 → 815 ms (3 runs) |
| Private                 | 146 → 148 MiB         | 171 / 175 → 172 MiB   |
| Private after GC        | 140 → 142 MiB         | 160 / 163 → 161 MiB   |
| Keystroke               | 33 → 33 ms            | 32 / 33 → 33 ms       |
| Enter reading mode      | 29 → 30 ms            | 111 / 110 → 59 ms     |

Individual small-document runs ranged over 705–807 ms before and 704–897 ms after. Startup did not improve.

### Closing a large document

A small and a large document were opened, the large one was scrolled and then closed.

| Large document | Close time | Nodes, start → after close (before / after this stage) | Private after GC, before / after this stage |
| -------------- | ---------- | ------------------------------------------------------ | ------------------------------------------- |
| Stress         | 65 → 77 ms | 1,690 → 1,670 / 1,723 → 1,703                          | 170 / 171 MiB (147 MiB before opening)      |
| Log            | 85 → 50 ms | 1,734 → 1,714 / 1,690 → 1,670                          | 169 / 161 MiB (150 MiB before opening)      |

### Look-ahead

In the stress document, before any scrolling, 0 of the 5 code blocks just below the viewport were highlighted before and 2 of 5 after. The other three are correct: two are plain logs without Prism tokens, and one has no declared language and waits for detection, which keeps its narrower 200 px margin.

## 6. Validation

| Check                                                           | Why                                                            | Result                                                                    |
| --------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `pnpm run typecheck`, circular imports, ESLint on changed files | Types and shared modules changed                               | Pass; one existing warning in `store/editor.ts:874`                       |
| Muya: block, selection, editor, search, state, history, utils   | Areas changed                                                  | 3,281 passed, 76 skipped (not skipped by this stage), 4 failed under load |
| Muya: clipboard, UI, top-level specs (in-memory DOM only)       | Callers of the changed selection and serialization code        | 875 passed, 1 failed under load                                           |
| Desktop: 14 targeted unit specs                                 | Removed snapshot, statistics, history, view state, outline     | 114 passed                                                                |
| `pnpm install --frozen-lockfile`, `pnpm run build:unpack`       | Dependency removal                                             | Pass                                                                      |
| E2E: 17 targeted spec files                                     | Search, outline, reading mode, tabs, code blocks, tables, undo | 83 passed, 3 failed; none is a regression, see below                      |
| Scripted check on the 10,000-line log in the application        | Chunking in a real layout                                      | Text identical, selection across chunks kept, search result reached       |

The five Muya failures occurred while suites were running side by side: four were 5 s timeouts and one followed from state left by a timed-out test. Both files pass without that load (109 of 109 in their directories).

E2E failures, compared with the approved build:

- `search-prefill-from-selection`, double-click selects a word: fails identically. Windows includes the trailing space in the selection.
- `find-replace`, "Escape hides matched code fence metadata": fails identically.
- `reading-mode`, "closing a locked dirty tab honors Cancel": intermittent. It failed 7 of 8 times on the approved build and 6 of 8 on this one. The cause was not investigated. Because it covers unsaved changes, it should be examined before the first stable release.

New or extended tests cover: painting cells without reading layout, chunk splitting, selection, eviction, editing and search in large logs, search matches surviving highlighting, colored levels beyond 2,000, linked-list lookups, and serialization of a frozen state.

**Not tested:** specs that use the real system clipboard (`selection-review-regressions` and three `reading-mode` tests), full suites, conformance suites, macOS and Linux, all 33 themes (no CSS changed), and the installer.

## 7. Dependency changes

- Removed `deep-equal` and `@types/deep-equal` from `packages/desktop`. No source, test, script or configuration file imports them; the last use was replaced in Stage 02B.
- Lockfile: 69 lines deleted, none added or changed. It drops the two packages and three that only `deep-equal` required (`es-get-iterator`, `is-arguments`, `object-is`). `fast-deep-equal` is a different package and remains.
- Both third-party notices were updated to match. No dependency was added or upgraded.
- `.gitignore`: added `/.stage*-runtime/` for local Node.js runtimes. No tracked file matches an ignore rule.

## 8. Remaining limitations

- Typing in a very large table costs about 113 ms per key at 2,000 rows. It is native layout of a single table.
- Tables are not virtualized: 2,000 rows need 84,000 nodes and about 0.5 GiB of private memory, or 0.9 GiB after a full scroll.
- Chromium keeps the layout of blocks that were scrolled through, so private memory grows while scrolling large documents.
- Large log blocks with a language other than log or plain text are still highlighted as one unit.
- Automatic language detection adds headers while scrolling, which shifts the content by about 2,800 px over the whole stress document. This is unchanged.
- Four Electron processes set the floor for small documents at about 140 MiB private and 420 MiB aggregate.

## 9. Readiness for Stage 07

Ready once this stage is approved. IPC, preload, CSP, sandboxing, sanitization and permissions were not changed and no Chromium flag was added. The scope recorded in the roadmap for Stage 07 still applies. Package size remains with Stage 08.
