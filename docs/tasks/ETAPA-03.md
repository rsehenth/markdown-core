# Stage 03 — Advanced Reading Experience

Status: **complete, pending owner acceptance**. Base: `2f8cd72f1faaffd32261f3f87fa7494a9847ed44`. The local branch was clean and three commits ahead of `origin/main` before this work.

## Findings and changes

- Ulysses blockquotes used partially transparent text on a gray background. The original colors had a calculated contrast of approximately 1.98:1. Text is now `#555` on the existing background, approximately 6.14:1. The owner has technically approved this correction.
- The same gray background was applied to GitHub Alerts, reducing the sampled Note's text and title contrast to approximately 4.14:1 and 4.28:1. Ulysses now leaves the alert background transparent, preserving its colored border and using the editor surface; those pairs calculate to approximately 4.53:1 and 4.68:1.
- Code comments were difficult to read in the sampled light, dark and Ulysses themes. They now reuse the existing theme-specific line-number color. Other syntax token colors are unchanged.
- Footnote definitions were rendered at 80% opacity. The desktop editor now renders them at full opacity; Ulysses uses the same readable text color for the definition and its label.

The existing General preference `defaultOpenMode` opens documents in reading mode. The existing outline, search, recent documents, tabs, reading/editing/source modes, code wrapping, line numbers, detection, per-block copy and Copy all remain in place. Alerts and footnotes are opt-in Markdown preferences. Code-block collapse was not implemented.

## Representative visual review

One [technical document](../assets/etapa-03/reading-sample.md) was reviewed in the default light, dark and Ulysses themes, at window sizes of 1280 × 900 and 700 × 900 with the outline visible. It contains headings, paragraphs, inline code, a link, a table, lists and task lists, a blockquote, a GitHub Note alert, two code blocks including a long line, a horizontal rule and a footnote. GitHub Alerts and footnotes were enabled for the review.

The sample remained within the editor's horizontal viewport at both widths; the long code line used its existing horizontal scrollbar. Captures show the beginning and the code/footnote portion of the same document. At 700 px, the visible editor area was 472 px wide. This is a representative review rather than an audit of all 33 themes, Markdown constructs, or display scales.

| Theme | 1280 px | 700 px |
| --- | --- | --- |
| Light | [Beginning](../assets/etapa-03/review-light-1280-top.png) · [Code and footnote](../assets/etapa-03/review-light-1280-bottom.png) | [Beginning](../assets/etapa-03/review-light-700-top.png) · [Code and footnote](../assets/etapa-03/review-light-700-bottom.png) |
| Dark | [Beginning](../assets/etapa-03/review-dark-1280-top.png) · [Code and footnote](../assets/etapa-03/review-dark-1280-bottom.png) | [Beginning](../assets/etapa-03/review-dark-700-top.png) · [Code and footnote](../assets/etapa-03/review-dark-700-bottom.png) |
| Ulysses | [Beginning](../assets/etapa-03/review-ulysses-1280-top.png) · [Code and footnote](../assets/etapa-03/review-ulysses-1280-bottom.png) | [Beginning](../assets/etapa-03/review-ulysses-700-top.png) · [Code and footnote](../assets/etapa-03/review-ulysses-700-bottom.png) |

Screenshots use the system's Portuguese UI locale.

## Validation and limits

- Environment: Node `24.24.0` and pnpm `10.33.4`. The portable Node archive was checked against the official SHA-256 listing.
- `pnpm run build:unpack` was run to validate and capture the changed CSS. The build reports existing large-chunk and CodeMirror mixed-import warnings.
- A focused temporary Playwright visual harness opened the sample in reading mode, captured the six theme/size combinations, checked the affected computed colors and footnote opacity, and checked that the sample fit the editor horizontally. It also observed the existing deferred syntax highlighting when scrolling into the code blocks. This was not a full E2E suite. Initial capture attempts exposed timing assumptions in the harness; those were corrected before final validation.
- In the earlier Ulysses review, the existing theme-contrast unit spec passed 36 tests on an intermediate version; it does not cover blockquotes. No unrelated previously approved functionality was re-tested.
- No benchmark was run for these visual-only changes. No DOM nodes, observers, dependencies, clipboard processing, Markdown serialization or highlighting scheduling were added.
- Other themes, custom CSS, other display scales, screen readers and platforms were not comprehensively reviewed. Search, selection, copy integrity and source-mode behavior were preserved by scope and not re-tested.
- No lockfile change, installation, commit, push, release or future-stage feature was made.
