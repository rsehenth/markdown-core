import engineCodeStyle from '../../../../../../muya/src/assets/styles/prismjs/light.theme.css?inline'
import { BASE_THEME_CSS, getThemeCss } from '@/util/theme'
import { codePalette, resolveValue, rootVars, splitRules, type CssRule } from '@/util/themeCompose'

export const themePreviewStyle = (name: string): Record<string, string> => {
  const vars = new Map([...rootVars(BASE_THEME_CSS), ...rootVars(getThemeCss(name) ?? '')])
  const value = (key: string, fallback: string): string =>
    resolveValue(vars.get(`--${key}`) ?? '', vars) || fallback
  return {
    background: value('editorBgColor', 'transparent'),
    color: value('editorColor', 'inherit'),
    '--preview-link': value('themeColor', 'currentColor'),
    '--preview-code': value('codeBgColor', 'transparent')
  }
}

const tokenColor = (rules: CssRule[], token: string): string | undefined => {
  let color: string | undefined
  for (const { selector, body } of rules) {
    if (!selector.split(',').some((part) => part.trim() === `.token.${token}`)) continue
    color = /(?:^|;)\s*color\s*:\s*([^;!]+)/.exec(body)?.[1].trim() ?? color
  }
  return color
}

export const codePreviewStyle = (name: string): Record<string, string> => {
  const css = getThemeCss(name) ?? ''
  const { background, color, muted } = codePalette(css, BASE_THEME_CSS)
  const rules = [...splitRules(engineCodeStyle), ...splitRules(css)]
  return {
    background,
    color,
    '--preview-comment': muted,
    '--preview-keyword': tokenColor(rules, 'keyword') ?? color,
    '--preview-string': tokenColor(rules, 'string') ?? color,
    '--preview-number': tokenColor(rules, 'number') ?? color,
    '--preview-function': tokenColor(rules, 'function') ?? color
  }
}
