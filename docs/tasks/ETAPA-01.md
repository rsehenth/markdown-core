# Stage 01 — Visual identity, UI/UX and initial experience

Status: **approved by the owner** (with the follow-up in `ETAPA-01B.md`).

Base commit: `cd8e7e6ba18c543800eeb487dd35e8d86fed0bbf`. Environment: Windows 11, Node `24.24.0`, pnpm `10.33.4`. No dependency was added and `pnpm-lock.yaml` is unchanged.

Design guidance: `no-ai-design-slop` from [MengTo/Skills](https://github.com/MengTo/Skills) (MIT), used as a review checklist. No code or assets were copied from it.

## 1. Visual identity

- **Mark:** an "M" drawn as one rounded stroke with a solid diamond (the "core") under its valley. Source: `packages/desktop/build/icons/markdown-core.svg`; document icon: `md.svg`.
- **Brand palette:** ink `#152238`, teal `#2dd4bf`, paper `#f8fafc`.
- **Default accent:** `#0f766e` in Cadmium Light and `#0d9488` in Dark (upstream green and blue). The other 31 themes are unchanged.
- **Icons:** Windows `.ico` (16–256 px), macOS `.icns` (16–1024 px), PNG 16–512 px, renderer logo, document/file-association icons. File names are unchanged, so packaging configuration needed no edits.
- **Tokens** (`assets/styles/index.css`): `--mc-brand-*`, `--mc-radius`, `--mc-space-1..3`, `--mc-transition`, `--mc-statusBarHeight`, `--mc-font-ui`. Colors stay driven by the theme variables, which is what keeps all 33 themes working.
- **Typography:** interface in Segoe UI Variable / system UI. Document fonts remain the user's preference.
- **About dialog:** new logo and description; original copyright kept, plus "Based on MarkText (MIT License)".

## 2. Screenshots

| File (in `docs/assets/etapa-01/`) | Shows |
| --- | --- |
| `01-edicao-claro-1280x720.png` | Editing, light theme, outline, code headers |
| `02-codigo-fonte-claro-1280x720.png` | Source mode |
| `03-leitura-claro-1280x720.png` | Reading mode with unsaved changes |
| `04-leitura-claro-1920x1080.png` | Reading mode |
| `05-edicao-escuro-barra-lateral-2560x1440.png` | Dark theme, side bar, recent documents |
| `06-edicao-escuro-barra-lateral-1280x720.png` | Same at 1280×720 |
| `07-seletor-de-temas.png` | Toolbar theme menu |
| `08-tema-dark-padrao-1280x720.png` | Default Dark theme |
| `09-sobre.png` | About dialog |

## 3. Implemented features

- **Top bar:** side bar toggle, new, open, save; Copy all, Reading / Editing / Source switch, theme menu, settings.
- **Copy all:** flushes pending input, copies the current Markdown (unsaved changes included) through the existing clipboard IPC, shows "Copied" or an error notification.
- **Status bar:** save state, mode, format · encoding · line ending, lines, characters, and the existing word statistics (moved from the title bar).
- **Side bar:** collapsible "Recent documents" list with the active document marked.
- **Code blocks:** line numbers on by default for new profiles; a header strip with the declared language; copy button visible in the header.
- **Reading:** heading rules and balanced headings in every mode; more line height and section spacing in reading mode.
- **Theme menu:** choosing a theme turns "follow system theme" off, otherwise the next system change would override the choice.
- **Accessibility:** keyboard order follows the visual order, pressed state on the mode buttons, `prefers-reduced-motion` respected.
- **Fix:** the reading-mode banner no longer stays on screen after returning to editing (inherited behavior).
- **i18n:** all new strings are translated in the 14 locales, as the build's locale validator requires.

## 4. Reused from MarkText

Muya rendering and editing, CodeMirror source mode, per-tab reading mode, outline panel, file tree and search, recent-documents store and IPC, word statistics, 33 themes, per-block copy button, line-number gutter, clipboard IPC, settings window.

## 5. Files

**New:** `components/titleBar/toolbar.vue`, `components/titleBar/documentActions.ts`, `components/statusBar/index.vue`, `components/sideBar/recentDocuments.vue`, `test/unit/specs/document-actions.spec.ts`, `build/icons/markdown-core.svg`, `docs/assets/etapa-01/`, this report.

**Changed:** title bar, app layout, side bar, editor styles, About dialog, document statistics popover placement, `store/editor.ts`, `store/preferences.ts`, `static/preference.json`, `index.css`, `dark.theme.css`, 14 locale files, icon binaries, two E2E specs, `ROADMAP.md`.

`schema.json` already declared line numbers on by default; `preference.json` and the store disagreed with it and now match.

## 6. Tests

| Check | Result |
| --- | --- |
| `pnpm run typecheck` | Passed |
| ESLint on changed TS/Vue files | 0 errors; 1 pre-existing warning in `store/editor.ts` |
| Targeted Vitest specs | 15 files, 161 passed |
| Targeted Playwright specs (14 files) | 87 passed, 2 failed on the first run; both fixed, their specs re-run and passed |
| Scripted walkthrough on an isolated profile | See below |

E2E was run because the title bar, word counter and line-number default changed. The two failures: the native title bar rendered an empty title element (code fixed), and a spec assumed line numbers were off by default (spec updated). One spec also had its word-counter selector moved to the status bar.

Walkthrough results: unchanged document copied byte-for-byte; unsaved edit included in the copy; file on disk untouched; copy in source mode carries no line numbers; block copy returns only the code; all three modes reachable; no toolbar overlap or page overflow at 800×600, 1280×720, 1920×1080 and 2560×1440; theme persisted across restart; the MarkText profile directory's modification time did not change.

The full unit, Muya, conformance and E2E suites were not run; Muya was not modified.

## 7. Build

`pnpm run build:unpack` passed. No installer was built.

| Bundle | Base commit | Stage 01 |
| --- | ---: | ---: |
| `main/index.js` | 1,123.35 kB (Stage 00B) | 1,123.35 kB |
| `preload/index.js` | 48.60 kB (Stage 00B) | 48.60 kB |
| renderer `index.js` | 7,084.73 kB | 7,059.04 kB |
| renderer `index.css` | 712.98 kB | 719.86 kB |

## 8. Performance

Base commit and Stage 01 were built on the same machine and measured with the same script: ~196 KB document (about 1,400 code blocks), median of 4 interleaved launches. Time is launch to rendered; memory is the sum of process working sets 6 s later.

| Build | Time | Memory |
| --- | ---: | ---: |
| Base commit (line numbers off, its default) | 4.84 s | 1,251 MiB |
| Stage 01, line numbers off | 4.27 s | 1,246 MiB |
| Stage 01, default (line numbers on) | 6.40 s | 1,360 MiB |

**The new interface costs nothing measurable; the line-number default does:** about +1.6 s and +110 MiB on this code-heavy document. Turning the preference off restores the baseline. The numbers are not comparable with Stage 00's 3.7 s / 1.11 GiB, which used another method and document.

## 9. Limitations

- Line-number cost on large documents (above). Not optimised in this stage.
- Existing profiles keep their stored line-number setting.
- Translations other than English and Portuguese are machine-written and unreviewed.
- The reading-mode switch in the statistics popover and the settings button in the side bar now duplicate toolbar controls. Removing them needs owner approval.
- Copy all has no keyboard shortcut or command-palette entry yet.
- The recent list refreshes when the active document changes; clearing history from the menu shows only then.
- A benign `ResizeObserver loop` console message appears when shrinking the window with the side bar open. The base commit does it too; no dialog is shown.
- Verified on Windows only. Other resolutions were emulated by viewport size; HiDPI scaling, screen readers, macOS and Linux were not tested.
- Icons were not checked in an installed application (taskbar, file associations).
- Linux packaging metadata and screenshots under `build/linux/` still show MarkText.

## 10. Recommendations for Stage 02

1. Decide on the line-number cost: keep the default, make it conditional on document size, or virtualise the gutter.
2. Automatic language detection for unlabeled fences (the header strip is ready for it).
3. Separate interface, document and code themes on top of the current CSS variables.
4. Keyboard shortcut and command-palette entry for Copy all.
5. Remove the two duplicated controls.
6. Native review of the PT-BR strings, including the Muya UI.
