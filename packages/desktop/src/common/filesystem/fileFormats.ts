/**
 * Single source of truth for supported document extensions, format classification,
 * Windows ProgId mapping, and conservative configuration syntax detection.
 *
 * Pure module (no Node/Electron imports) so main, preload, renderer and tests
 * share identical rules.
 */

export type FileAssociationExtension =
  | 'md'
  | 'markdown'
  | 'mdown'
  | 'mkd'
  | 'mkdn'
  | 'txt'
  | 'text'
  | 'log'
  | 'ini'
  | 'cfg'
  | 'conf'

export type DocumentKind = 'markdown' | 'plaintext' | 'config'

export interface FileAssociationDescriptor {
  readonly ext: FileAssociationExtension
  readonly kind: DocumentKind
  readonly primary: boolean
  readonly progId: string
  readonly progIdDescription: string
  readonly labelKey: string
  readonly descriptionKey: string
  readonly mimeType: string
}

export const PRIMARY_FILE_EXTENSION: FileAssociationExtension = 'md'

export const MARKDOWN_ASSOCIATION_EXTENSIONS: readonly FileAssociationExtension[] = Object.freeze([
  'md',
  'markdown',
  'mdown',
  'mkd',
  'mkdn'
])

export const PLAIN_TEXT_EXTENSIONS: readonly FileAssociationExtension[] = Object.freeze([
  'txt',
  'text',
  'log'
])

export const CONFIG_EXTENSIONS: readonly FileAssociationExtension[] = Object.freeze([
  'ini',
  'cfg',
  'conf'
])

/**
 * Legacy Markdown extensions kept for opening/searching existing files.
 * They are intentionally excluded from the 11-extension association catalog.
 */
export const LEGACY_MARKDOWN_EXTENSIONS: readonly string[] = Object.freeze([
  'mdwn',
  'mdtxt',
  'mdtext',
  'mdx'
])

export const FILE_ASSOCIATION_PROGIDS = Object.freeze({
  markdown: 'MarkdownCore.Document',
  plaintext: 'MarkdownCore.PlainText',
  config: 'MarkdownCore.Config'
} as const)

export const FILE_ASSOCIATION_CATALOG: readonly FileAssociationDescriptor[] = Object.freeze([
  {
    ext: 'md',
    kind: 'markdown',
    primary: true,
    progId: FILE_ASSOCIATION_PROGIDS.markdown,
    progIdDescription: 'Markdown Core Markdown Document',
    labelKey: 'preferences.fileAssociations.kinds.markdown',
    descriptionKey: 'preferences.fileAssociations.extensions.md',
    mimeType: 'text/markdown'
  },
  {
    ext: 'markdown',
    kind: 'markdown',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.markdown,
    progIdDescription: 'Markdown Core Markdown Document',
    labelKey: 'preferences.fileAssociations.kinds.markdown',
    descriptionKey: 'preferences.fileAssociations.extensions.markdown',
    mimeType: 'text/markdown'
  },
  {
    ext: 'mdown',
    kind: 'markdown',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.markdown,
    progIdDescription: 'Markdown Core Markdown Document',
    labelKey: 'preferences.fileAssociations.kinds.markdown',
    descriptionKey: 'preferences.fileAssociations.extensions.mdown',
    mimeType: 'text/markdown'
  },
  {
    ext: 'mkd',
    kind: 'markdown',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.markdown,
    progIdDescription: 'Markdown Core Markdown Document',
    labelKey: 'preferences.fileAssociations.kinds.markdown',
    descriptionKey: 'preferences.fileAssociations.extensions.mkd',
    mimeType: 'text/markdown'
  },
  {
    ext: 'mkdn',
    kind: 'markdown',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.markdown,
    progIdDescription: 'Markdown Core Markdown Document',
    labelKey: 'preferences.fileAssociations.kinds.markdown',
    descriptionKey: 'preferences.fileAssociations.extensions.mkdn',
    mimeType: 'text/markdown'
  },
  {
    ext: 'txt',
    kind: 'plaintext',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.plaintext,
    progIdDescription: 'Markdown Core Plain Text Document',
    labelKey: 'preferences.fileAssociations.kinds.plaintext',
    descriptionKey: 'preferences.fileAssociations.extensions.txt',
    mimeType: 'text/plain'
  },
  {
    ext: 'text',
    kind: 'plaintext',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.plaintext,
    progIdDescription: 'Markdown Core Plain Text Document',
    labelKey: 'preferences.fileAssociations.kinds.plaintext',
    descriptionKey: 'preferences.fileAssociations.extensions.text',
    mimeType: 'text/plain'
  },
  {
    ext: 'log',
    kind: 'plaintext',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.plaintext,
    progIdDescription: 'Markdown Core Plain Text Document',
    labelKey: 'preferences.fileAssociations.kinds.log',
    descriptionKey: 'preferences.fileAssociations.extensions.log',
    mimeType: 'text/plain'
  },
  {
    ext: 'ini',
    kind: 'config',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.config,
    progIdDescription: 'Markdown Core Configuration File',
    labelKey: 'preferences.fileAssociations.kinds.config',
    descriptionKey: 'preferences.fileAssociations.extensions.ini',
    mimeType: 'text/plain'
  },
  {
    ext: 'cfg',
    kind: 'config',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.config,
    progIdDescription: 'Markdown Core Configuration File',
    labelKey: 'preferences.fileAssociations.kinds.config',
    descriptionKey: 'preferences.fileAssociations.extensions.cfg',
    mimeType: 'text/plain'
  },
  {
    ext: 'conf',
    kind: 'config',
    primary: false,
    progId: FILE_ASSOCIATION_PROGIDS.config,
    progIdDescription: 'Markdown Core Configuration File',
    labelKey: 'preferences.fileAssociations.kinds.config',
    descriptionKey: 'preferences.fileAssociations.extensions.conf',
    mimeType: 'text/plain'
  }
])

export const FILE_ASSOCIATION_EXTENSIONS: readonly FileAssociationExtension[] = Object.freeze(
  FILE_ASSOCIATION_CATALOG.map((item) => item.ext)
)

export const DEFAULT_FILE_ASSOCIATIONS: readonly FileAssociationExtension[] = Object.freeze([
  PRIMARY_FILE_EXTENSION
])

export const ALL_MARKDOWN_ENGINE_EXTENSIONS: readonly string[] = Object.freeze([
  ...MARKDOWN_ASSOCIATION_EXTENSIONS,
  ...LEGACY_MARKDOWN_EXTENSIONS
])

export const SUPPORTED_DOCUMENT_EXTENSIONS: readonly string[] = Object.freeze([
  ...ALL_MARKDOWN_ENGINE_EXTENSIONS,
  ...PLAIN_TEXT_EXTENSIONS,
  ...CONFIG_EXTENSIONS
])

export const SUPPORTED_DOCUMENT_INCLUSIONS: readonly string[] = Object.freeze(
  SUPPORTED_DOCUMENT_EXTENSIONS.map((ext) => `*.${ext}`)
)

export const extractExtension = (pathnameOrFilename: string | null | undefined): string => {
  if (!pathnameOrFilename || typeof pathnameOrFilename !== 'string') return ''
  // Ignore trailing dots/spaces (Windows canonicalization) without mutating valid names.
  const cleaned = pathnameOrFilename.replace(/[ .]+$/, '')
  const lastSep = Math.max(cleaned.lastIndexOf('/'), cleaned.lastIndexOf('\\'))
  const base = lastSep >= 0 ? cleaned.slice(lastSep + 1) : cleaned
  const dot = base.lastIndexOf('.')
  if (dot <= 0 || dot === base.length - 1) return ''
  return base.slice(dot + 1).toLowerCase()
}

export const isFileAssociationExtension = (value: unknown): value is FileAssociationExtension =>
  typeof value === 'string' &&
  (FILE_ASSOCIATION_EXTENSIONS as readonly string[]).includes(value.toLowerCase())

export const normalizeFileAssociationSelection = (
  extensions: readonly string[]
): FileAssociationExtension[] => {
  const allowed = new Set<string>()
  for (const item of extensions) {
    if (typeof item !== 'string') continue
    const ext = item.replace(/^\./, '').toLowerCase()
    if (isFileAssociationExtension(ext)) allowed.add(ext)
  }
  // Keep deterministic catalog order.
  return FILE_ASSOCIATION_EXTENSIONS.filter((ext) => allowed.has(ext))
}

export interface DocumentFormatInfo {
  readonly ext: string
  readonly kind: DocumentKind
  readonly usesMarkdownEngine: boolean
  readonly formatLabelKey: string
}

export const getDocumentFormat = (pathnameOrFilename: string | null | undefined): DocumentFormatInfo => {
  const ext = extractExtension(pathnameOrFilename)
  if ((PLAIN_TEXT_EXTENSIONS as readonly string[]).includes(ext)) {
    return {
      ext,
      kind: 'plaintext',
      usesMarkdownEngine: false,
      formatLabelKey: ext === 'log' ? 'statusBar.formatLog' : 'statusBar.formatPlainText'
    }
  }
  if ((CONFIG_EXTENSIONS as readonly string[]).includes(ext)) {
    return {
      ext,
      kind: 'config',
      usesMarkdownEngine: false,
      formatLabelKey: 'statusBar.formatConfig'
    }
  }
  return {
    ext,
    kind: 'markdown',
    usesMarkdownEngine: true,
    formatLabelKey: 'statusBar.formatMarkdown'
  }
}

export const isPlainTextOrConfigDocument = (pathnameOrFilename: string | null | undefined): boolean =>
  !getDocumentFormat(pathnameOrFilename).usesMarkdownEngine

export const hasSupportedDocumentExtension = (filename: string | null | undefined): boolean => {
  const ext = extractExtension(filename)
  return !!ext && SUPPORTED_DOCUMENT_EXTENSIONS.includes(ext)
}

export const getAssociationDescriptor = (
  ext: FileAssociationExtension
): FileAssociationDescriptor => {
  const match = FILE_ASSOCIATION_CATALOG.find((item) => item.ext === ext)
  if (!match) {
    throw new Error(`Unsupported file association extension: ${ext}`)
  }
  return match
}

const INI_SECTION_RE = /^\[[^[\]\r\n]+\](?:\s*[#;].*)?$/
const INI_KEY_VALUE_RE = /^[A-Za-z_][A-Za-z0-9_.\- ]*\s*[=:]\s*.*$/
const INI_COMMENT_RE = /^[#;]/
const BLOCK_BRACE_RE = /[{}]\s*$/
const XML_TAG_RE = /^<\/?[A-Za-z][A-Za-z0-9:_-]*(?:\s|>|\/)/

const MAX_CONFIG_SAMPLE_BYTES = 16 * 1024
const MAX_CONFIG_SAMPLE_LINES = 256

/**
 * Conservatively decides whether a `.ini`, `.cfg`, or `.conf` file should use
 * CodeMirror's `properties` highlighting mode. Ambiguous files (free-form prose,
 * brace-delimited blocks, XML, shell-like scripts, etc.) return `null` so they
 * render as plain text instead of being misclassified.
 */
export const detectConfigSyntaxMode = (content: string | null | undefined): 'properties' | null => {
  if (!content || typeof content !== 'string') return null
  const sample = content.length > MAX_CONFIG_SAMPLE_BYTES
    ? content.slice(0, MAX_CONFIG_SAMPLE_BYTES)
    : content
  const lines = sample.split(/\r?\n/, MAX_CONFIG_SAMPLE_LINES)

  let structuralCount = 0
  let keyValueCount = 0
  let sectionCount = 0
  let unrecognizedCount = 0
  let blockSyntaxCount = 0

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || INI_COMMENT_RE.test(line)) continue
    if (XML_TAG_RE.test(line) || BLOCK_BRACE_RE.test(line)) {
      blockSyntaxCount++
      continue
    }
    if (INI_SECTION_RE.test(line)) {
      sectionCount++
      structuralCount++
      continue
    }
    if (INI_KEY_VALUE_RE.test(line)) {
      keyValueCount++
      structuralCount++
      continue
    }
    unrecognizedCount++
  }

  if (structuralCount === 0 || (keyValueCount === 0 && sectionCount === 0)) {
    return null
  }
  if (blockSyntaxCount > 0) {
    return null
  }
  const totalContentLines = structuralCount + unrecognizedCount
  if (totalContentLines === 0) return null
  return structuralCount / totalContentLines >= 0.7 ? 'properties' : null
}
