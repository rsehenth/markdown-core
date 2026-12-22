# Stage 04 — Advanced Theme Engine

Status: **complete, technically approved by the owner with reservations, addressed below**. Base: the Stage 03 commit on top of `2f8cd72f`.

## Theme architecture

| Layer     | Preference         | Empty value          | Applies to                                                     |
| --------- | ------------------ | -------------------- | -------------------------------------------------------------- |
| Interface | `theme` (existing) | —                    | Title bar, side bar, tabs, status bar, menus, popups, settings |
| Document  | `documentTheme`    | follows `theme`      | Editor, reading and source views (`.document-body`)            |
| Code      | `codeTheme`        | follows the document | Code, front matter, HTML, math and diagram source blocks       |
| Accent    | `accentColor`      | theme accent         | Interface and document, contrast-adjusted for each background  |

`util/themeCompose.ts` splits the existing stylesheets into variable, chrome, document and code layers and recombines them into the one `<style id="ag-theme">` element. With all new preferences empty, that element holds the previous theme CSS followed by one comment-color rule, so existing preference files need no migration.

### Approaches considered

1. **Recompose the existing CSS (chosen).** No theme file is rewritten and linked mode is unchanged.
2. Rewrite the 32 theme files into separate interface, document and code files: cleaner sources, but a large diff with visual regression risk.
3. Scope themes with iframes or shadow DOM: a change to the rendering engine.

### What the code theme controls

The code theme styles programming blocks: Markdown code blocks and the source of front matter, HTML, math and diagram blocks. It does not style inline code, which follows the document theme. Markdown source-code mode (the CodeMirror editor, including fenced code inside it) follows the document theme.

## Custom CSS

Custom CSS is still injected after the theme, so it wins at equal specificity.

- **Linked mode:** behaves as before. `:root` variable overrides and selectors such as `.token.comment` keep working.
- **Independent document theme:** the document palette is declared on `.document-body`, so `:root` variable overrides reach the interface only. Target `.document-body` for the document. It exists in both modes, but in linked mode it does not paint itself, so set `background` and `color` together with the variables.
- **Independent code theme:** code block colors are declared on the block, so target `.mu-code-block`.

```css
/* Document surface and text, in either mode */
.document-body {
  --editorBgColor: #fffdf7;
  --editorColor: #222222;
  --editor-color: #222222;
  background: var(--editorBgColor);
  color: var(--editorColor);
}
.document-body .mu-container h1 {
  color: #0b6b63;
}

/* Code blocks */
.mu-code-block {
  --codeBlockBgColor: #f6f8fa;
  --code-block-bg-color: #f6f8fa;
}
.token.comment {
  color: #5f6b7a;
}
```

The built-in Dark and Ulysses themes set comment color with `.mu-code-block .token.comment` (Stage 03); override those with the same selector.

## Customization

- Appearance settings: interface, document and code theme pickers with previews, light/dark filter and search; a "one theme" switch; accent color; restore default appearance. Custom CSS and editor fonts are not reset.
- Code theme choices: the 33 theme palettes plus two original ones, Markdown Core Light and Markdown Core Dark. No third-party assets or dependencies were added.
- Fonts, font size, line height and page width: the existing Editor preferences are reused; the Appearance page points to them.
- Custom theme presets and theme import: not implemented; see Future improvements.
- The toolbar theme menu still selects the interface theme and says so when layers are independent.

## Changes that also affect linked themes

- **Code comments use the theme's line-number color in all themes.** Before, 30 of the 33 themes rendered comments below 4.5:1 (22 below 3:1, lowest 1.72:1). The lowest measured value is now 4.5:1. This extends the Stage 03 correction.
- **Solarized Light blockquotes** use the theme's muted text color (`--editorColor50`) instead of a 60% transparent one: about 2.2:1 before, 4.5:1 now.
- The title bar hover rule `var(sideBarTitleColor)` was invalid. It is now `var(--sideBarTitleColor)`, matching the existing 0.25 s color transition on the title.
- CSS minification is enabled. On a same-source comparison, main CSS went from 724.5 to 652.6 KB and main renderer JavaScript (which holds the theme strings) from 3,769 to 3,686 KB. Sampled computed styles (15 elements × 33 themes, 495 values) were identical.
- A light/dark switch rebuilds the editor only when the document contains diagrams; before, it always rebuilt it and dropped highlighting.

## Screenshots

Captured from the built application at 1280 × 800.

| Interface / document / code                            | Capture                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------ |
| Linked Light                                           | [1](../assets/etapa-04/1-linked-light.png)                         |
| Dark / Light / Markdown Core Dark                      | [2](../assets/etapa-04/2-dark-ui-light-document.png)               |
| Light / Nord / Markdown Core Light                     | [3](../assets/etapa-04/3-light-ui-nord-document.png)               |
| Ulysses / Dark / Solarized Light                       | [4](../assets/etapa-04/4-ulysses-ui-dark-document.png)             |
| Dracula / Solarized Light / Tokyo Night, custom accent | [5](../assets/etapa-04/5-dracula-ui-solarized-document-accent.png) |
| Appearance settings                                    | [6](../assets/etapa-04/6-settings-independent.png)                 |
| Code theme picker                                      | [7](../assets/etapa-04/7-code-theme-picker.png)                    |

## Validation

Node `24.24.0`, pnpm `10.33.4`, Windows 11.

- Targeted Vitest specs (composition, contrast, locales, preference file and search, theme styles, native theme, Mermaid theme): 165 passed.
- After the review corrections, only the affected checks were run: the composition and contrast specs (46 passed), the independent-theme E2E case, `build:unpack`, `typecheck`, ESLint on the changed files, and a temporary harness for comment color in all 33 themes, the Solarized Light quote color, custom CSS precedence and the recipe above in both modes. Capture 5 was retaken.
- `themes.spec.ts` E2E: 5 passed, including a new independent-theme case.
- Temporary Playwright harness, removed afterwards: a preference file without the new keys stays linked; a highlighted token node survives theme switches; enabling system following changes only the interface; choices persist across a restart; restore defaults works from the settings window.
- `typecheck` and `build:unpack` pass; ESLint reports no errors on changed files.
- Not run: full unit, E2E, Muya and conformance suites; benchmarks (theme switching only composes strings); installer; macOS and Linux.

## Remaining limitations

- With an independent document theme, custom CSS that overrides theme variables on `:root` no longer reaches the document; target `.document-body`.
- Source mode colors follow the document theme, not the code theme.
- Independent document and code themes do not change with the system appearance.
- An independent theme may appear a moment after the window opens, once preferences load.
- Inherited palettes were audited for comments, line numbers and Solarized Light blockquotes only; other text may be faint in some themes.
- The accent control shows a teal swatch while the theme's own accent is in use.
- Narrow window layouts and screen readers were not re-reviewed.

## Future improvements

Not implemented; each needs owner approval.

- Custom theme presets: save, apply and delete named combinations of the three themes and the accent color.
- Theme import: a validated, declarative local format. No JavaScript execution and no remote resources.
