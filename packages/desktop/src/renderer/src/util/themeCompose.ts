// Composes independent interface, document and code appearance from the existing
// theme stylesheets. Pure string work: switching themes only swaps CSS, so no
// document is re-parsed or re-highlighted.

export interface ThemeSource {
  id: string
  css: string
}

export interface ComposeInput {
  ui: ThemeSource
  document: ThemeSource
  code: ThemeSource
  /** `:root` defaults of the engine and the app, needed to rebuild a scoped palette. */
  baseCss: string
  /** A theme stylesheet holding the `--a-b: var(--aB)` aliases the engine reads. */
  aliasCss: string
  accent?: string
}

export interface CssRule {
  selector: string
  body: string
}

type Layer = 'vars' | 'chrome' | 'document' | 'code'
type Vars = Map<string, string>
type Rgba = [number, number, number, number]

const DOCUMENT_SCOPE = '.document-body'
const CODE_SCOPE =
  '.mu-code-block, .mu-frontmatter, .mu-html-container, .mu-math-container, .mu-diagram-container'
const WHITE: Rgba = [255, 255, 255, 1]
const BLACK: Rgba = [0, 0, 0, 1]
// Most palettes' own comment colours fail 4.5:1. This follows them at equal
// specificity, so custom CSS, which is injected later, still wins.
const COMMENT_RULE = '.token.comment { color: var(--mc-line-number-color); }'
// The editor width preference lives on `:root`; a scoped palette must not shadow it.
const UNSCOPED_VARS = new Set(['--editorAreaWidth', '--editor-area-width'])

export const splitRules = (css: string): CssRule[] => {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules: CssRule[] = []
  let depth = 0
  let start = 0
  let open = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      if (depth++ === 0) open = i
    } else if (text[i] === '}' && --depth === 0) {
      const head = text.slice(start, open)
      rules.push({
        selector: head.slice(head.lastIndexOf(';') + 1).trim(),
        body: text.slice(open + 1, i)
      })
      start = i + 1
    }
  }
  return rules
}

const layerOf = (selector: string): Layer => {
  if (selector === ':root') return 'vars'
  if (/\.token|\.namespace|language-|\bpre\./.test(selector)) return 'code'
  return /scrollbar|title-bar|side-bar|editor-tabs|tabs-container|open-project|recent-files|\.el-|v-modal|input-wrapper|mu-front-menu|mu-float/.test(
    selector
  )
    ? 'chrome'
    : 'document'
}

export const rootVars = (css: string): Vars => {
  const vars: Vars = new Map()
  for (const { selector, body } of splitRules(css)) {
    if (selector !== ':root') continue
    for (const declaration of body.split(';')) {
      const colon = declaration.indexOf(':')
      const name = declaration.slice(0, colon).trim()
      if (colon > 0 && name.startsWith('--')) vars.set(name, declaration.slice(colon + 1).trim())
    }
  }
  return vars
}

export const resolveValue = (value: string, vars: Vars, depth = 0): string => {
  const match = /^var\(\s*(--[\w-]+)\s*(?:,\s*([\s\S]+))?\)$/.exec(value.trim())
  if (!match || depth > 10) return value.trim()
  const next = vars.get(match[1]) ?? match[2]
  return next === undefined ? '' : resolveValue(next, vars, depth + 1)
}

export const parseColor = (value: string): Rgba | null => {
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(value)?.[1]
  if (hex) {
    const full = hex.length < 6 ? [...hex].map((c) => c + c).join('') : hex
    const [r, g, b, a = 255] = full.match(/../g)!.map((pair) => parseInt(pair, 16))
    return [r, g, b, a / 255]
  }
  const parts = /^rgba?\(([^)]+)\)$/i
    .exec(value)?.[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
  if (!parts || parts.length < 3)
    return value === 'white' ? WHITE : value === 'black' ? BLACK : null
  const alpha = parts[3]
  return [
    Number(parts[0]),
    Number(parts[1]),
    Number(parts[2]),
    alpha === undefined ? 1 : alpha.endsWith('%') ? parseFloat(alpha) / 100 : Number(alpha)
  ]
}

export const over = ([r, g, b, a]: Rgba, base: Rgba): Rgba => [
  Math.round(r * a + base[0] * (1 - a)),
  Math.round(g * a + base[1] * (1 - a)),
  Math.round(b * a + base[2] * (1 - a)),
  1
]

const luminance = ([r, g, b]: Rgba): number => {
  const channel = (c: number): number => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export const contrast = (a: Rgba, b: Rgba): number => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

/** Moves a colour toward black or white until it reaches `ratio` against `background`. */
export const ensureContrast = (color: Rgba, background: Rgba, ratio = 4.5): Rgba => {
  const target = contrast(BLACK, background) > contrast(WHITE, background) ? BLACK : WHITE
  for (let step = 0; step <= 20; step++) {
    const mixed = over([target[0], target[1], target[2], step / 20], color)
    if (contrast(mixed, background) >= ratio) return mixed
  }
  return target
}

const toHex = ([r, g, b]: Rgba): string =>
  '#' + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')

const colorVar = (vars: Vars, name: string, base: Rgba): Rgba => {
  const color = parseColor(resolveValue(vars.get(name) ?? '', vars))
  return color ? over(color, base) : base
}

/** Opaque code colours of a theme, so a code block stays readable on any document. */
export const codePalette = (
  themeCss: string,
  baseCss: string
): { background: string; color: string; muted: string } => {
  const vars = new Map([...rootVars(baseCss), ...rootVars(themeCss)])
  const page = colorVar(vars, '--editorBgColor', WHITE)
  const background = colorVar(vars, '--codeBlockBgColor', page)
  const readable = (name: string): string =>
    toHex(ensureContrast(colorVar(vars, name, background), background))
  return {
    background: toHex(background),
    color: readable('--codeBlockColor'),
    muted: readable('--mc-line-number-color')
  }
}

const declarations = (entries: Array<[string, string]>): string =>
  entries.map(([name, value]) => `  ${name}: ${value};`).join('\n')

const accentRule = (selector: string, accent: Rgba, themeCss: string, baseCss: string): string => {
  const vars = new Map([...rootVars(baseCss), ...rootVars(themeCss)])
  const page = colorVar(vars, '--editorBgColor', WHITE)
  const sideBar = colorVar(vars, '--sideBarBgColor', page)
  const main = ensureContrast(ensureContrast(accent, page), sideBar)
  const strong = toHex(ensureContrast(accent, WHITE))
  const hex = toHex(main)
  const alpha = (value: number): string => `rgba(${main[0]}, ${main[1]}, ${main[2]}, ${value})`
  return `${selector} {\n${declarations([
    ['--themeColor', hex],
    ...[10, 20, 30, 40, 50, 60, 70, 80, 90].map((step): [string, string] => [
      `--themeColor${step}`,
      alpha(step / 100)
    ]),
    ['--theme-color', hex],
    ['--highlightColor', alpha(0.4)],
    ['--highlight-color', alpha(0.4)],
    ['--linkColor', hex],
    ['--link-color', hex],
    ['--blockquoteBorderColor', hex],
    ['--blockquote-border-color', hex],
    ['--mc-ui-accent', hex],
    ['--mc-accent-strong', strong],
    ['--buttonPrimaryBgColor', strong],
    ['--buttonPrimaryBgColorHover', strong],
    ['--buttonPrimaryBgColorActive', strong],
    ['--buttonPrimaryFontColor', '#ffffff']
  ])}\n}`
}

const scopedDocument = (themeCss: string, baseCss: string, aliasCss: string): string => {
  const aliases = [...rootVars(aliasCss)].filter(
    ([name, value]) => name.includes('-', 2) && /^var\(--\w+\)$/.test(value)
  )
  const vars = new Map([...aliases, ...rootVars(baseCss), ...rootVars(themeCss)])
  const entries = [...vars].filter(([name]) => !UNSCOPED_VARS.has(name))
  return `${DOCUMENT_SCOPE} {\n${declarations(entries)}
  color: var(--editorColor);
  background: var(--editorBgColor);
  caret-color: var(--editorColor);
}`
}

const codeOverride = (themeCss: string, baseCss: string): string => {
  const { background, color, muted } = codePalette(themeCss, baseCss)
  const border = `${color}26`
  const overrides = declarations([
    ['--codeBlockBgColor', background],
    ['--code-block-bg-color', background],
    ['--codeBlockColor', color],
    ['--code-block-color', color],
    ['--editorColor', color],
    ['--editor-color', color],
    ['--editorColor50', muted],
    ['--editor-color-50', muted],
    ['--editorColor10', border],
    ['--editor-color-10', border],
    ['--iconColor', muted],
    ['--icon-color', muted],
    ['--mc-line-number-color', muted]
  ])
  return `${DOCUMENT_SCOPE} { --mc-doc-color: var(--editorColor); }
${CODE_SCOPE} {
${overrides}
}
.mu-code-block:not(.mu-has-code-header) .mu-language-input { color: var(--mc-doc-color); }`
}

const pick = (rules: CssRule[], layers: Layer[]): string[] =>
  rules
    .filter((rule) => layers.includes(layerOf(rule.selector)))
    .map((rule) => `${rule.selector} {${rule.body}}`)

export const composeThemeCss = (input: ComposeInput): string => {
  const { ui, document: page, code, baseCss, aliasCss } = input
  const sameDocument = page.id === ui.id
  const parts: string[] = []

  if (sameDocument && code.id === ui.id) {
    parts.push(ui.css)
  } else {
    const uiRules = splitRules(ui.css)
    const pageRules = sameDocument ? uiRules : splitRules(page.css)
    if (sameDocument) {
      parts.push(...pick(uiRules, ['vars', 'chrome', 'document']))
    } else {
      parts.push(
        ...pick(uiRules, ['vars', 'chrome']),
        scopedDocument(page.css, baseCss, aliasCss),
        ...pick(pageRules, ['document'])
      )
    }
    if (code.id === page.id) {
      parts.push(...pick(pageRules, ['code']))
    } else {
      parts.push(...pick(splitRules(code.css), ['code']), codeOverride(code.css, baseCss))
    }
  }

  parts.push(COMMENT_RULE)

  const accent = input.accent ? parseColor(input.accent) : null
  if (accent) {
    parts.push(accentRule(':root', accent, ui.css, baseCss))
    if (!sameDocument) parts.push(accentRule(DOCUMENT_SCOPE, accent, page.css, baseCss))
  }

  return parts.join('\n')
}
