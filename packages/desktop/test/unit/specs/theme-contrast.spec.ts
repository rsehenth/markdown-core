import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const RENDERER = resolve(__dirname, '../../../src/renderer/src')
const THEME_DIR = resolve(RENDERER, 'assets/themes')
const BASE_CSS = resolve(RENDERER, 'assets/styles/index.css')

type Rgb = [number, number, number]
type Rgba = [number, number, number, number]

const parseVars = (css: string): Record<string, string> => {
  const vars: Record<string, string> = {}
  const re = /(--[\w-]+)\s*:\s*([^;]+);/g
  let m: RegExpExecArray | null
  while ((m = re.exec(css))) vars[m[1]] = m[2].trim()
  return vars
}

const resolveVar = (value: string, vars: Record<string, string>, depth = 0): string => {
  if (depth > 20) return ''
  const str = value.trim()
  const match = /^var\(\s*(--[\w-]+)\s*(?:,\s*([\s\S]+))?\)$/.exec(str)
  if (!match) return str
  const resolved = vars[match[1]]
  if (resolved !== undefined && resolved !== str) return resolveVar(resolved, vars, depth + 1)
  return match[2] ? resolveVar(match[2], vars, depth + 1) : ''
}

const toRgba = (raw: string): Rgba | null => {
  const str = raw.trim()
  let m: RegExpExecArray | null
  if ((m = /^#([0-9a-fA-F]{3,4})$/.exec(str))) {
    const h = m[1]
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.slice(0, 3).split('').map(c => c + c).join('')
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
      h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1
    ]
  }
  if ((m = /^#([0-9a-fA-F]{6,8})$/.exec(str))) {
    const h = m[1]
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
      h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
    ]
  }
  if ((m = /^rgba?\(([^)]+)\)$/i.exec(str))) {
    const p = m[1].split(/[,\s]+/).filter(Boolean).map(Number)
    if (p.length < 3) return null
    return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]
  }
  return null
}

const resolveColor = (name: string, vars: Record<string, string>): Rgba | null => {
  const raw = vars[name]
  if (!raw) return null
  return toRgba(resolveVar(raw, vars))
}

const must = <T>(value: T | null | undefined, label: string): T => {
  if (value === null || value === undefined) throw new Error(`missing ${label}`)
  return value
}

const over = (fg: Rgba, bg: Rgb): Rgb => {
  const a = fg[3]
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)]
}

const relLum = ([r, g, b]: Rgb): number => {
  const f = (c: number): number => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

const contrast = (a: Rgb, b: Rgb): number => {
  const l1 = relLum(a)
  const l2 = relLum(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

const effective = (fg: Rgba, bg: Rgb): Rgb => (fg[3] < 1 ? over(fg, bg) : [fg[0], fg[1], fg[2]])

const backgroundVariants = (
  bgVar: string,
  surface: Rgb,
  vars: Record<string, string>
): Rgb[] => {
  const raw = vars[bgVar] ?? ''
  const resolved = resolveVar(raw, vars)
  if (/linear-gradient/i.test(resolved)) {
    const stops = [...resolved.matchAll(/#[0-9a-fA-F]{3,8}/g)].map(m => must(toRgba(m[0]), 'gradient stop'))
    return stops.map(stop => effective(stop, surface))
  }
  const bgRaw = resolveColor(bgVar, vars)
  if (!bgRaw) throw new Error(`unresolved background ${bgVar}`)
  return [effective(bgRaw, surface)]
}

const pair = (
  fgVar: string,
  bgVar: string,
  surfaceVar: string,
  vars: Record<string, string>
): number => {
  const surfaceRaw = resolveColor(surfaceVar, vars) ?? [255, 255, 255, 1]
  const surface: Rgb = [surfaceRaw[0], surfaceRaw[1], surfaceRaw[2]]
  const fgRaw = resolveColor(fgVar, vars)
  if (!fgRaw) throw new Error(`unresolved foreground ${fgVar}`)
  const bgs = backgroundVariants(bgVar, surface, vars)
  return Math.min(...bgs.map((bg) => contrast(effective(fgRaw, bg), bg)))
}

const oklabLightness = (color: Rgb): number => {
  const [r, g, b] = color.map((c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2104542553 * Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) +
    0.793617785 * Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) -
    0.0040720468 * Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
}

const oklchToRgb = (lightness: number, chroma: number, hue: number): Rgb => {
  const a = chroma * Math.cos((hue * Math.PI) / 180)
  const b = chroma * Math.sin((hue * Math.PI) / 180)
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  const encode = (value: number): number => {
    const x = Math.min(1, Math.max(0, value))
    return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)
  }
  return [
    encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ]
}

const SEMANTIC_CSS = resolve(__dirname, '../../../../muya/src/assets/styles/semanticHighlights.css')
const semanticColors = [
  ...readFileSync(SEMANTIC_CSS, 'utf8').matchAll(
    /mu-semantic-(\w+)\) \{\s*color: oklch\(from var\(--editor-color\) clamp\(([\d.]+), \(l - ([\d.]+)\) \* 1000, ([\d.]+)\) ([\d.]+) (\d+)deg \/ 100%\);\s*background-color: color-mix\(in srgb, currentcolor (\d+)%/g
  )
].map(([, kind, ...numbers]) => ({ kind, numbers: numbers.map(Number) }))

const baseCss = readFileSync(BASE_CSS, 'utf8')
const baseVars = parseVars(baseCss.slice(baseCss.indexOf(':root {'), baseCss.indexOf('\n}')))
const themeFiles = readdirSync(THEME_DIR).filter(f => f.endsWith('.theme.css')).sort()
const themeCss = (file: string): string => readFileSync(resolve(THEME_DIR, file), 'utf8')

const themeCases = [
  { name: 'light (default tokens)', vars: baseVars },
  ...themeFiles.map((file) => ({
    name: file.replace('.theme.css', ''),
    vars: { ...baseVars, ...parseVars(themeCss(file)) }
  }))
]

describe('built-in theme contrast', () => {
  it('covers all 33 bundled themes plus the default light tokens', () => {
    expect(themeFiles).toHaveLength(32)
    expect(themeCases).toHaveLength(33)
  })

  for (const { name, vars } of themeCases) {
    it(`${name}: interface text and controls meet contrast targets`, () => {
      for (const token of ['--editorColor', '--editorColor80', '--editorColor60', '--editorColor50']) {
        expect(pair(token, '--editorBgColor', '--editorBgColor', vars), `${token}`).toBeGreaterThanOrEqual(4.5)
      }
      for (const token of ['--sideBarColor', '--sideBarTitleColor', '--sideBarTextColor']) {
        expect(pair(token, '--sideBarBgColor', '--editorBgColor', vars), `${token}`).toBeGreaterThanOrEqual(4.5)
      }
      expect(pair('--floatFontColor', '--floatBgColor', '--editorBgColor', vars)).toBeGreaterThanOrEqual(4.5)
      expect(pair('--buttonFontColor', '--buttonBgColor', '--editorBgColor', vars)).toBeGreaterThanOrEqual(4.5)
      expect(pair('--codeBlockColor', '--codeBlockBgColor', '--editorBgColor', vars)).toBeGreaterThanOrEqual(4.5)
      expect(pair('--mc-line-number-color', '--codeBlockBgColor', '--editorBgColor', vars)).toBeGreaterThanOrEqual(4.5)

      expect(pair('--iconColor', '--editorBgColor', '--editorBgColor', vars)).toBeGreaterThanOrEqual(3)
      expect(pair('--iconColor', '--sideBarBgColor', '--editorBgColor', vars)).toBeGreaterThanOrEqual(3)
      expect(pair('--sideBarIconColor', '--sideBarBgColor', '--editorBgColor', vars)).toBeGreaterThanOrEqual(3)

      expect(pair('--mc-ui-accent', '--editorBgColor', '--editorBgColor', vars)).toBeGreaterThanOrEqual(4.5)
      expect(pair('--mc-ui-accent', '--sideBarBgColor', '--editorBgColor', vars)).toBeGreaterThanOrEqual(4.5)

      const primaryFont = resolveColor('--buttonPrimaryFontColor', vars)
      const primaryBgRaw = vars['--buttonPrimaryBgColor']
      expect(primaryFont).not.toBeNull()
      if (primaryBgRaw && /linear-gradient/i.test(primaryBgRaw)) {
        const stops = [...primaryBgRaw.matchAll(/#[0-9a-fA-F]{3,8}/g)].map(m => must(toRgba(m[0]), 'gradient stop'))
        expect(stops.length).toBeGreaterThan(0)
        const font = must(primaryFont, 'primary font')
        for (const stop of stops)
          expect(contrast(effective(font, effective(stop, [0, 0, 0])), effective(stop, [0, 0, 0]))).toBeGreaterThanOrEqual(4.5)
      }
      else {
        const primaryBg = must(resolveColor('--buttonPrimaryBgColor', vars), 'primary background')
        const font = effective(must(primaryFont, 'primary font'), effective(primaryBg, [255, 255, 255]))
        expect(contrast(font, effective(primaryBg, [255, 255, 255]))).toBeGreaterThanOrEqual(4.5)
      }
    })
  }

  it('semantic status colours are readable on every document and code surface', () => {
    expect(semanticColors.map(({ kind }) => kind)).toEqual(['success', 'warning', 'error', 'info'])
    for (const { name, vars } of themeCases) {
      const text = must(resolveColor('--editorColor', vars), `${name} text`)
      const page = effective(must(resolveColor('--editorBgColor', vars), `${name} page`), [255, 255, 255])
      for (const { kind, numbers: [low, threshold, high, chroma, hue, tint] } of semanticColors) {
        const lightness = oklabLightness([text[0], text[1], text[2]]) > threshold ? high : low
        const color = oklchToRgb(lightness, chroma, hue)
        for (const surface of [page, ...backgroundVariants('--codeBlockBgColor', page, vars)]) {
          const background = over([...color, tint / 100], surface)
          expect(contrast(color, background), `${name} ${kind}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('Ulysses no longer has the low-contrast text reported in Stage 01B', () => {
    const ulysses = must(themeCases.find(t => t.name === 'ulysses'), 'ulysses theme')
    expect(pair('--editorColor', '--editorBgColor', '--editorBgColor', ulysses.vars)).toBeGreaterThanOrEqual(4.5)
    expect(pair('--sideBarColor', '--sideBarBgColor', '--editorBgColor', ulysses.vars)).toBeGreaterThanOrEqual(4.5)
  })

  it('Solarized Light quotes are readable', () => {
    const solarized = must(themeCases.find(t => t.name === 'solarized-light'), 'solarized light theme')
    expect(pair('--blockquoteTextColor', '--editorBgColor', '--editorBgColor', solarized.vars)).toBeGreaterThanOrEqual(4.5)
  })

  it('notification surfaces keep white text legible', () => {
    const white: Rgb = [255, 255, 255]
    for (const token of ['--notificationInfoBg', '--notificationWarningBg', '--notificationErrorBg']) {
      const color = resolveColor(token, baseVars)
      expect(color, token).not.toBeNull()
      expect(contrast(effective(must(color, token), white), white), token).toBeGreaterThanOrEqual(4.5)
    }
    for (const { name, vars } of themeCases) {
      const primary = resolveColor('--notificationPrimaryBg', vars)
      expect(primary, `${name} notificationPrimaryBg`).not.toBeNull()
      expect(contrast(effective(must(primary, `${name} notificationPrimaryBg`), white), white), `${name} notificationPrimaryBg`).toBeGreaterThanOrEqual(4.5)
      const strong = resolveColor('--mc-accent-strong', vars)
      expect(strong, `${name} accent-strong`).not.toBeNull()
      expect(contrast(effective(must(strong, `${name} accent-strong`), white), white), `${name} accent-strong`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
