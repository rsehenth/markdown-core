import {
  THEME_STYLE_ID,
  COMMON_STYLE_ID,
  DEFAULT_CODE_FONT_FAMILY,
  oneDarkThemes,
  railscastsThemes
} from '../config'
import {
  dark,
  graphite,
  materialDark,
  oneDark,
  ulysses,
  dracula,
  nord,
  catppuccinMocha,
  gruvboxDark,
  tokyoNight,
  tokyoNightStorm,
  solarizedDark,
  ayuDark,
  ayuMirage,
  everforestDark,
  rosePine,
  rosePineMoon,
  monokaiPro,
  synthwave84,
  horizonDark,
  palenight,
  oxocarbonDark,
  kanagawa,
  nightfox,
  cyberdream,
  catppuccinLatte,
  gruvboxLight,
  tokyoNightLight,
  solarizedLight,
  ayuLight,
  everforestLight,
  rosePineDawn,
  markdownCoreLightCode,
  markdownCoreDarkCode
} from './themeColor'
import { composeThemeCss } from './themeCompose'
import { isDarkThemeId, resolveDocumentTheme } from 'common/theme'
import engineBaseStyle from '../../../../../muya/src/assets/styles/index.css?inline'
import appBaseStyle from '../assets/styles/index.css?inline'
import { isLinux } from './index'

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const ORIGINAL_THEME = '#409EFF'

const patchTheme = (css: string): string => {
  return `@media not print {\n${css}\n}`
}

const getEmojiPickerPatch = (): string => {
  return isLinux
    ? '.mu-emoji-picker section .emoji-wrapper .item span { font-family: sans-serif, "Noto Color Emoji"; }'
    : ''
}

const LIGHT_CSS =
  ':root {\n  --link-color: var(--linkColor);\n  --blockquote-border-color: var(--blockquoteBorderColor);\n}'

const THEME_CSS: Record<string, () => string> = {
  light: () => LIGHT_CSS,
  dark,
  'material-dark': materialDark,
  ulysses,
  graphite,
  'one-dark': oneDark,
  dracula,
  nord,
  'catppuccin-mocha': catppuccinMocha,
  'gruvbox-dark': gruvboxDark,
  'tokyo-night': tokyoNight,
  'tokyo-night-storm': tokyoNightStorm,
  'solarized-dark': solarizedDark,
  'ayu-dark': ayuDark,
  'ayu-mirage': ayuMirage,
  'everforest-dark': everforestDark,
  'rose-pine': rosePine,
  'rose-pine-moon': rosePineMoon,
  'monokai-pro': monokaiPro,
  'synthwave-84': synthwave84,
  'horizon-dark': horizonDark,
  palenight,
  'oxocarbon-dark': oxocarbonDark,
  kanagawa,
  nightfox,
  cyberdream,
  'catppuccin-latte': catppuccinLatte,
  'gruvbox-light': gruvboxLight,
  'tokyo-night-light': tokyoNightLight,
  'solarized-light': solarizedLight,
  'ayu-light': ayuLight,
  'everforest-light': everforestLight,
  'rose-pine-dawn': rosePineDawn
}

const CODE_CSS: Record<string, () => string> = {
  ...THEME_CSS,
  'markdown-core-light': markdownCoreLightCode,
  'markdown-core-dark': markdownCoreDarkCode
}

export const BASE_THEME_CSS = `${engineBaseStyle}\n${appBaseStyle}`

/** Stylesheet of a theme or code palette, or `undefined` for an unknown id. */
export const getThemeCss = (id: string): string | undefined => CODE_CSS[id]?.()

export interface AppearanceOptions {
  documentTheme?: string
  codeTheme?: string
  accentColor?: string
}

export const addThemeStyle = (theme: string, appearance: AppearanceOptions = {}): void => {
  const { documentTheme, codeTheme, accentColor } = appearance
  // Ids come from a user-editable file: anything unknown falls back to the linked theme.
  const requested = resolveDocumentTheme(theme, documentTheme)
  const documentId = THEME_CSS[requested] ? requested : theme
  const codeId = codeTheme && CODE_CSS[codeTheme] ? codeTheme : documentId
  const isCmRailscasts = railscastsThemes.includes(documentId)
  const isCmOneDark = oneDarkThemes.includes(documentId)
  let themeStyleEle = document.querySelector(`#${THEME_STYLE_ID}`) as HTMLStyleElement | null
  if (!themeStyleEle) {
    themeStyleEle = document.createElement('style')
    themeStyleEle.id = THEME_STYLE_ID
    document.head.appendChild(themeStyleEle)
  }

  if (THEME_CSS[theme]) {
    themeStyleEle.innerHTML = patchTheme(
      composeThemeCss({
        ui: { id: theme, css: THEME_CSS[theme]() },
        document: { id: documentId, css: getThemeCss(documentId) ?? '' },
        code: { id: codeId, css: getThemeCss(codeId) ?? '' },
        baseCss: BASE_THEME_CSS,
        aliasCss: dark(),
        accent: accentColor
      })
    )
  }

  // workaround: use dark icons. `dark` follows the document, `mc-ui-dark` the interface.
  document.body.classList.toggle('dark', isCmOneDark || isCmRailscasts)
  document.body.classList.toggle('mc-ui-dark', isDarkThemeId(theme))

  const cm = document.querySelector('.CodeMirror')
  if (cm) {
    cm.classList.remove('cm-s-default')
    cm.classList.remove('cm-s-one-dark')
    cm.classList.remove('cm-s-railscasts')
    if (isCmOneDark) {
      cm.classList.add('cm-s-one-dark')
    } else if (isCmRailscasts) {
      cm.classList.add('cm-s-railscasts')
    } else {
      cm.classList.add('cm-s-default')
    }
  }
}

export const setEditorWidth = (value: string): void => {
  const EDITOR_WIDTH_STYLE_ID = 'editor-width'
  let result = ''
  if (value && /^[0-9]+(?:ch|px|%)$/.test(value)) {
    // Include 100px horizontal padding; both editor modes consume distinct width variables.
    const width = `calc(100px + ${value})`
    result = `:root { --editorAreaWidth: ${width}; --editor-area-width: ${width}; }`
  }
  let styleEle = document.querySelector(`#${EDITOR_WIDTH_STYLE_ID}`) as HTMLStyleElement | null
  if (!styleEle) {
    styleEle = document.createElement('style')
    styleEle.setAttribute('id', EDITOR_WIDTH_STYLE_ID)
    document.head.appendChild(styleEle)
  }

  styleEle.innerHTML = result
}

export interface CommonStyleOptions {
  codeFontFamily: string
  codeFontSize: number | string
  hideScrollbar?: boolean
  [key: string]: unknown
}

export const addCommonStyle = (options: CommonStyleOptions): void => {
  const { codeFontFamily, codeFontSize, hideScrollbar } = options
  const resolvedCodeFont = codeFontFamily ? `${codeFontFamily}, ${DEFAULT_CODE_FONT_FAMILY}` : DEFAULT_CODE_FONT_FAMILY
  let sheet = document.querySelector(`#${COMMON_STYLE_ID}`) as HTMLStyleElement | null
  if (!sheet) {
    sheet = document.createElement('style')
    sheet.id = COMMON_STYLE_ID
    document.head.appendChild(sheet)
  }

  let scrollbarStyle = ''
  if (hideScrollbar) {
    scrollbarStyle = '::-webkit-scrollbar {display: none;}'
  }

  sheet.innerHTML = `${scrollbarStyle}
.CodeMirror {
font-family: ${resolvedCodeFont};
font-size: ${codeFontSize}px;
}

${getEmojiPickerPatch()}
`
}

export interface CustomStyleOptions {
  customCss?: string
  [key: string]: unknown
}

export const addCustomStyle = (options: CustomStyleOptions): void => {
  const { customCss } = options
  if (!customCss) {
    document.querySelector('#custom-styles')?.remove()
    return
  }

  let customStyleEle = document.querySelector('#custom-styles') as HTMLStyleElement | null
  if (!customStyleEle) {
    customStyleEle = document.createElement('style')
    customStyleEle.id = 'custom-styles'
    document.head.appendChild(customStyleEle)
  }
  customStyleEle.innerHTML = customCss
}

export interface AddStylesOptions extends CommonStyleOptions, AppearanceOptions {
  theme: string
}

// Append common sheet and theme at the end of head - order is important.
export const addStyles = (options: AddStylesOptions): void => {
  const { theme } = options
  addThemeStyle(theme, options)
  addCommonStyle(options)
}
