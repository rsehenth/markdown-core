import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  codePalette,
  composeThemeCss,
  contrast,
  parseColor,
  rootVars,
  splitRules,
  type ThemeSource
} from '@/util/themeCompose'
import bundled from '../../../static/preference.json'
import { APPEARANCE_DEFAULTS } from 'common/theme'
import schema from '../../../src/shared/preferences/schema.json'

const ASSETS = resolve(__dirname, '../../../src/renderer/src/assets')
const read = (path: string): string => readFileSync(resolve(ASSETS, path), 'utf8')
const optional = (path: string): string => {
  try {
    return read(path)
  } catch {
    return ''
  }
}

const theme = (id: string): ThemeSource => ({
  id,
  css: optional(`themes/${id}.theme.css`) + '\n' + optional(`themes/prismjs/${id}.theme.css`)
})
const light: ThemeSource = { id: 'light', css: ':root { --link-color: var(--linkColor); }' }
const baseCss = [
  readFileSync(resolve(__dirname, '../../../../muya/src/assets/styles/index.css'), 'utf8'),
  read('styles/index.css')
].join('\n')
const aliasCss = read('themes/dark.theme.css')
const compose = (ui: ThemeSource, document = ui, code = document, accent?: string): string =>
  composeThemeCss({ ui, document, code, baseCss, aliasCss, accent })

const appThemes = readdirSync(resolve(ASSETS, 'themes'))
  .filter((file) => file.endsWith('.theme.css'))
  .map((file) => file.replace('.theme.css', ''))

describe('theme composition', () => {
  it('adds only the comment colour to a linked theme, at a specificity custom CSS can beat', () => {
    for (const id of ['dark', 'ulysses']) {
      expect(compose(theme(id))).toBe(
        `${theme(id).css}\n.token.comment { color: var(--mc-line-number-color); }`
      )
    }
  })

  it('keeps interface document rules out of an independent document theme', () => {
    const css = compose(theme('ulysses'), theme('dark'))
    expect(css).toContain('--editorBgColor: #f3f3f3')
    expect(css).not.toContain('.mu-container blockquote::before')
    const scoped = splitRules(css).find((rule) => rule.selector === '.document-body')!
    expect(scoped.body).toContain('--editorBgColor: #282828')
    expect(scoped.body).toContain('--editor-bg-color: var(--editorBgColor)')
    expect(scoped.body).toContain('background: var(--editorBgColor)')
    // The page width preference is set on :root and must keep winning.
    expect(scoped.body).not.toContain('--editorAreaWidth')
  })

  it('takes token colours and an opaque block surface from the code theme only', () => {
    const css = compose(theme('dark'), theme('dark'), theme('nord'))
    expect(css).toContain('#616e88') // Nord comment
    expect(css).not.toContain('slategray') // Dark comment
    expect(css).toContain('--codeBlockBgColor: #3b4252')
    expect(css).not.toContain('.document-body {\n')
    expect(codePalette(light.css, baseCss).background).toBe('#f7f7f7')
  })

  it('keeps code block text and line numbers readable for every code palette', () => {
    for (const id of [...appThemes, 'light', 'markdown-core-light', 'markdown-core-dark']) {
      const css = id === 'light' ? light.css : theme(id).css
      const palette = codePalette(css, baseCss)
      const background = parseColor(palette.background)!
      expect(contrast(parseColor(palette.color)!, background), id).toBeGreaterThanOrEqual(4.5)
      expect(contrast(parseColor(palette.muted)!, background), id).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps every token of the original palettes readable', () => {
    for (const id of ['markdown-core-light', 'markdown-core-dark']) {
      const { css } = theme(id)
      const background = parseColor(codePalette(css, baseCss).background)!
      const colors = [...css.matchAll(/^\s*color:\s*(#[\da-f]{6});/gim)].map((match) => match[1])
      expect(colors.length).toBeGreaterThan(8)
      for (const color of colors) {
        expect(contrast(parseColor(color)!, background), `${id} ${color}`).toBeGreaterThanOrEqual(
          4.5
        )
      }
    }
  })

  it('adjusts a low-contrast accent separately for interface and document', () => {
    const css = compose(light, theme('dark'), theme('dark'), '#ffff00')
    const accents = splitRules(css).filter((rule) => rule.body.includes('--mc-ui-accent: #'))
    const backgrounds = { ':root': '#ffffff', '.document-body': '#282828' }
    for (const [selector, background] of Object.entries(backgrounds)) {
      const rule = accents.filter((item) => item.selector === selector).at(-1)!
      const accent = /--mc-ui-accent: (#[\da-f]{6})/.exec(rule.body)![1]
      const strong = /--mc-accent-strong: (#[\da-f]{6})/.exec(rule.body)![1]
      expect(contrast(parseColor(accent)!, parseColor(background)!)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(parseColor(strong)!, parseColor('#ffffff')!)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('reads a declaration that lost its last semicolon', () => {
    expect(rootVars(':root{--a:red;--b:#fff}').get('--b')).toBe('#fff')
  })
})

describe('appearance preferences', () => {
  it('default to the linked theme, so existing preference files do not change', () => {
    for (const [key, value] of Object.entries(APPEARANCE_DEFAULTS)) {
      expect((bundled as Record<string, unknown>)[key], key).toBe(value)
    }
    expect([schema.documentTheme.default, schema.codeTheme.default]).toEqual(['', ''])
  })

  it('accept only #rrggbb or empty as accent', () => {
    const pattern = new RegExp(schema.accentColor.pattern)
    expect(['', '#0f766e'].every((value) => pattern.test(value))).toBe(true)
    expect(['red', '#fff', '#0f766e;}'].some((value) => pattern.test(value))).toBe(false)
  })
})
