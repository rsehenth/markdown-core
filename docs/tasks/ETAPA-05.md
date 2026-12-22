# Stage 05 — Smart Technical Reports

Status: **complete, technically approved by the owner**. Base: `d4b8f61981168d7cb74082fbf2ed04d01ff5c2d0`. Semantic highlighting stays enabled by default in reading mode.

Reading mode now colors explicit status words (PASS, WARN, ERROR, INFO and their equivalents) in tables, lists, status lines and logs. It works offline, uses fixed rules and adds no dependency.

## How it works

| Piece                                                    | Role                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `packages/muya/src/utils/semanticStatus.ts`              | Pure classifier: text and context in, token offsets out                            |
| `packages/muya/src/editor/semanticHighlights.ts`         | Decides which rendered blocks qualify and paints them                              |
| `packages/muya/src/assets/styles/semanticHighlights.css` | Four colors derived from the active text color                                     |
| `semanticHighlighting` preference                        | On by default; Preferences → Appearance → Text Editor; localized in all 14 locales |

Painting uses the browser's CSS Custom Highlight API. It colors text ranges without adding elements, so the document DOM, selection, clipboard, undo history and Markdown are not involved.

- **Rendering hook:** a block is classified again only when Muya re-renders it. There is no document scan per keystroke; in editing mode the hook only clears ranges.
- **Visibility:** paragraphs, list items and table cells use the existing Stage 02B `VisibilityGate`. Code blocks follow their own deferred reveal. No observer was added.
- **State:** painted ranges are kept per live block and dropped on re-render, document switch, mode change, preference change and destroy. There is no text cache.
- **Themes:** colors are recalculated by CSS, so a theme switch repaints without re-parsing. Code blocks with an independent code theme get their own tones.

### Alternative considered

Wrapping tokens in `<span>` elements would allow badge shapes, but it changes the DOM that selection, copy and search depend on.

## Rules

Matching depends on position. Words inside ordinary sentences are never colored.

| Context                                 | Colored                                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Table cell (not the header row)         | The whole cell in any case (`Passed`), or a leading status (`✅ PASS (12 ms)`)                              |
| List item                               | A leading `PASS:`, `[FAIL]`, `ERROR text`; an uppercase status after a separator at the end (`Build: PASS`) |
| Paragraph                               | An uppercase label (`WARNING: …`), or the value of a status label (`Status: passed`, `Resultado: APROVADO`) |
| `log`, `text` and unlabeled code blocks | The level at the start of a line, after an optional time, `[thread]` and `- module -` fields                |

- **Success:** PASS, PASSED, SUCCESS, SUCCEEDED, SUCCESSFUL, OK, DONE, COMPLETED, SUCESSO, PASSOU, APROVADO/A, CONCLUÍDO/A.
- **Warning:** WARN, WARNING, CAUTION, SKIP, SKIPPED, PENDING, AVISO, ALERTA, ATENÇÃO, IGNORADO/A, PENDENTE.
- **Error:** ERROR, FAIL, FAILED, FAILURE, FATAL, CRITICAL, ERRO, FALHA, FALHOU, REPROVADO/A, CRÍTICO/A; in logs also ERR and SEVERE.
- **Info:** INFO, NOTICE, INFORMAÇÃO; in logs also DEBUG and TRACE.

Left uncolored on purpose: zero counters (`Failed: 0`), struck-through text, capitalized phrases (`AVISO DE PRIVACIDADE`), identifiers (`ERROR_CODE`, `error.log`), headings, and blocks with a declared or detected programming language, which remain Prism's.

## Performance

Measured in the built application by alternating the preference within one session, four runs each way.

| Document             | Enter reading, off | Enter reading, on | Scroll frame p50 (off / on) |
| -------------------- | ------------------ | ----------------- | --------------------------- |
| 10,000-line log      | 732–928 ms         | 821–989 ms        | 13.3 / 13.3–13.4 ms         |
| 400-row status table | 984–1,188 ms       | 1,024–1,177 ms    | 13.3 / 13.3 ms              |

- The log costs roughly 80 ms more on entering reading mode; the table difference is within noise. Two of the four log runs with highlighting on had a p95 scroll frame of about 27 ms instead of 13 ms.
- Classifying 10,000 log lines takes about 2–5 ms.
- Coloring stops after the first 2,000 levels of a single log block, to bound painting work.

## Screenshots

Captured from the built application at 1280 × 860 with `packages/desktop/test/e2e/data/technical-report.md`.

| View                                   | Capture                                               |
| -------------------------------------- | ----------------------------------------------------- |
| Editing mode, unchanged                | [1](../assets/etapa-05/1-editing-unchanged.png)       |
| Reading, Light                         | [2](../assets/etapa-05/2-reading-light.png)           |
| Logs and Prism blocks, Light           | [3](../assets/etapa-05/3-reading-logs-light.png)      |
| Logs and Prism blocks, Dracula         | [4](../assets/etapa-05/4-reading-logs-dracula.png)    |
| Reading, Dracula                       | [5](../assets/etapa-05/5-reading-dracula.png)         |
| Highlighting disabled                  | [6](../assets/etapa-05/6-disabled.png)                |
| Dracula code theme on a Light document | [7](../assets/etapa-05/7-dark-code-on-light-page.png) |
| Preference                             | [8](../assets/etapa-05/8-preference.png)              |

## Validation

Node `24.24.0`, pnpm `10.33.4`, Windows 11.

- **Muya:** 13 targeted spec files, 221 tests passed. They cover the new classifier and painter, code blocks, read-only mode, transactions, options and content replacement.
- **Desktop unit:** contrast, preference search and locale specs, 121 passed. The contrast spec now requires 4.5:1 for each status color, on the page and on code blocks, in all 33 themes.
- **E2E:** the new `semantic-highlights.spec.ts` passed. It opens the report and checks every painted token, theme change, disabling through the settings search, identical text and HTML copy output with the feature on and off, tab switch, all three modes, Prism tokens and an unchanged file on disk. `themes.spec.ts` also passed.
- `typecheck` and `build:unpack` pass; ESLint, Stylelint and the circular-import check report no errors on the changed code.
- **Two builds instead of one:** the first exposed a real defect, fixed before the second. The settings search listed the preference but opened a page without its control.
- **Clipboard:** early runs of the E2E spec used the real system clipboard and overwrote the owner's contents, which cannot be recovered. The spec now reads copy output from an in-memory event, following the clipboard policy added to `AGENTS.md`.
- **Not run:** full unit, E2E, Muya and conformance suites; installer; macOS and Linux; screen readers.

## Limitations

- Reading mode only. While typing, the browser edits text directly, so ranges could drift from the words they mark; editing mode would need its own update path.
- HTML, PDF and print output are not colored.
- The meaning of a word is not interpreted: a `Critical` cell in a priority column is red.
- Hashes, paths, versions and counters such as `120 passed, 3 failed` are not colored.
- Status is never conveyed by color alone, because the word itself is the status. Nothing extra is announced to screen readers.

## Findings outside this stage

Not changed. Both are recorded for Stage 06 in `ROADMAP.md`, with an evaluation of the 2,000-occurrence limit per log block.

- **The Stage 02B look-ahead has no effect in the editor.** `VisibilityGate` sets `rootMargin: 800px`, but the document scrolls inside a nested container, where the browser ignores that margin. Blocks are therefore processed when they become visible, not 800 px earlier. A probe reached 765 px with `rootMargin` and 1,572 px with `scrollMargin`, in an 800 px window. Switching the option looks like a one-line fix, but it changes Prism timing and the Stage 02B memory figures.
- **A 2,000-row table did not enter reading mode within 30 s**, with highlighting off. The base commit was not measured.
