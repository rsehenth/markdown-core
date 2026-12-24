/** Reading presets: named values for the typography preferences, nothing else. */
export interface Typography {
  editorFontFamily: string
  fontSize: number
  lineHeight: number
  paragraphSpacing: number
  pageMargin: number
  // Only the Document and Focus layouts honour it; Wide and Technical use the full width.
  editorLineWidth: string
  // Plain-text files and Source mode.
  codeFontSize: number
}

export const READING_PRESETS = {
  comfortable: {
    editorFontFamily: 'Open Sans', fontSize: 17, lineHeight: 1.7, paragraphSpacing: 0.8,
    pageMargin: 50, editorLineWidth: '760px', codeFontSize: 15
  },
  compact: {
    editorFontFamily: 'Open Sans', fontSize: 14, lineHeight: 1.4, paragraphSpacing: 0.3,
    pageMargin: 32, editorLineWidth: '1000px', codeFontSize: 13
  },
  extended: {
    editorFontFamily: 'Georgia, serif', fontSize: 19, lineHeight: 1.8, paragraphSpacing: 1.1,
    pageMargin: 64, editorLineWidth: '640px', codeFontSize: 16
  },
  technical: {
    editorFontFamily: 'Open Sans', fontSize: 15, lineHeight: 1.5, paragraphSpacing: 0.6,
    pageMargin: 40, editorLineWidth: '960px', codeFontSize: 14
  }
} as const satisfies Record<string, Typography>

export type PresetName = keyof typeof READING_PRESETS | 'custom'
export const PRESET_NAMES: PresetName[] = ['comfortable', 'compact', 'extended', 'technical', 'custom']

const KEYS = Object.keys(READING_PRESETS.comfortable) as (keyof Typography)[]

export const typographyOf = (source: Typography): Typography =>
  Object.fromEntries(KEYS.map((key) => [key, source[key]])) as unknown as Typography

/** The preset whose values are all in effect, so a single edit reads as Custom. */
export const activePreset = (current: Typography): PresetName =>
  PRESET_NAMES.find(
    (name) => name !== 'custom' && KEYS.every((key) => current[key] === READING_PRESETS[name][key])
  ) ?? 'custom'

export interface PresetChange {
  values: Partial<Typography>
  // Set when the user's own typography is about to be replaced.
  previous?: Typography
}

/**
 * What choosing `name` has to write. Custom brings back the typography the user
 * had before the first preset; choosing it without one changes nothing.
 */
export const presetChange = (
  name: PresetName,
  current: Typography,
  previous: Record<string, unknown> | null
): PresetChange => {
  if (name === 'custom') {
    const values: Record<string, unknown> = {}
    // Stored data: keep only known keys of the expected type.
    for (const key of KEYS) {
      if (typeof previous?.[key] === typeof current[key]) values[key] = previous![key]
    }
    return { values: activePreset(current) === 'custom' ? {} : (values as Partial<Typography>) }
  }
  const change: PresetChange = { values: { ...READING_PRESETS[name] } }
  if (activePreset(current) === 'custom') {
    change.previous = typographyOf(current)
  }
  return change
}
