import fs from 'fs'
import path from 'path'
import { isFile, isFile2, isSymbolicLink } from './index'
import { minimatch } from 'minimatch'
import {
  SUPPORTED_DOCUMENT_EXTENSIONS,
  SUPPORTED_DOCUMENT_INCLUSIONS,
  extractExtension
} from './fileFormats'

export {
  FILE_ASSOCIATION_CATALOG,
  FILE_ASSOCIATION_EXTENSIONS,
  FILE_ASSOCIATION_PROGIDS,
  DEFAULT_FILE_ASSOCIATIONS,
  PRIMARY_FILE_EXTENSION,
  MARKDOWN_ASSOCIATION_EXTENSIONS,
  PLAIN_TEXT_EXTENSIONS,
  CONFIG_EXTENSIONS,
  LEGACY_MARKDOWN_EXTENSIONS,
  ALL_MARKDOWN_ENGINE_EXTENSIONS,
  SUPPORTED_DOCUMENT_EXTENSIONS,
  SUPPORTED_DOCUMENT_INCLUSIONS,
  getDocumentFormat,
  isPlainTextOrConfigDocument,
  hasSupportedDocumentExtension,
  detectConfigSyntaxMode,
  normalizeFileAssociationSelection,
  isFileAssociationExtension,
  getAssociationDescriptor,
  extractExtension
} from './fileFormats'

export type {
  FileAssociationExtension,
  FileAssociationDescriptor,
  DocumentKind,
  DocumentFormatInfo
} from './fileFormats'

// Kept for upstream/legacy callers expecting the full list of openable document
// extensions (including plain-text and config files). Use `getDocumentFormat()`
// to distinguish Markdown documents from plain-text/configuration documents.
export const MARKDOWN_EXTENSIONS: readonly string[] = SUPPORTED_DOCUMENT_EXTENSIONS

export const MARKDOWN_INCLUSIONS: readonly string[] = SUPPORTED_DOCUMENT_INCLUSIONS

export const IMAGE_EXTENSIONS: readonly string[] = Object.freeze([
  'jpeg',
  'jpg',
  'png',
  'gif',
  'svg',
  'webp'
])

// Extensions the OS shell will execute rather than open in an application.
// Opening one of these via shell.openPath runs code, so a markdown link
// pointing at a co-located script/executable must be confirmed first (#3575).
// The vulnerable path is cross-platform, so the list covers Windows, macOS and
// Linux launchers — not just Windows.
export const DANGEROUS_EXECUTABLE_EXTENSIONS: readonly string[] = Object.freeze([
  // Windows — native executables, installers and control-panel items
  'exe',
  'com',
  'scr',
  'pif',
  'cpl',
  'msi',
  'msp',
  'msc',
  'gadget',
  'application',
  // Windows — shell / batch
  'bat',
  'cmd',
  // Windows Script Host
  'js',
  'jse',
  'vbs',
  'vbe',
  'wsf',
  'wsh',
  'ws',
  'wsc',
  'hta',
  // PowerShell
  'ps1',
  'ps1xml',
  'ps2',
  'ps2xml',
  'psc1',
  'psc2',
  'psd1',
  'psm1',
  // Windows — shortcuts, registry and JVM launchers
  'lnk',
  'inf',
  'reg',
  'scf',
  'jar',
  'jnlp',
  // macOS — Terminal scripts and app bundles
  'command',
  'app',
  // Linux — desktop entries and self-contained executables
  'desktop',
  'appimage',
  'run'
])

/**
 * Returns true if the path's extension is one the OS will execute as code
 * (script or binary), so opening it warrants a confirmation prompt.
 */
export const isDangerousExecutableFile = (filepath: string): boolean => {
  if (!filepath || typeof filepath !== 'string') return false
  // Windows strips trailing dots/spaces during ShellExecute canonicalization,
  // so `update.js.` / `<./update.js >` still run `update.js` — strip them
  // before reading the extension or the guard is trivially bypassed.
  const ext = path.extname(filepath.replace(/[ .]+$/, '')).slice(1).toLowerCase()
  return !!ext && DANGEROUS_EXECUTABLE_EXTENSIONS.includes(ext)
}

export const hasMarkdownExtension = (filename: string): boolean => {
  const ext = extractExtension(filename)
  return !!ext && MARKDOWN_EXTENSIONS.includes(ext)
}

export const isImageFile = (filepath: string): boolean => {
  const ext = path.extname(filepath).slice(1).toLowerCase()
  return !!ext && IMAGE_EXTENSIONS.includes(ext) && isFile(filepath)
}

/**
 * Returns true if the path is a markdown file or symbolic link to one.
 */
export const isMarkdownFile = (filepath: string): boolean => {
  if (!isFile2(filepath)) return false

  if (isSymbolicLink(filepath)) {
    const targetPath = path.resolve(path.dirname(filepath), fs.readlinkSync(filepath))
    return isFile(targetPath) && hasMarkdownExtension(targetPath)
  }
  return hasMarkdownExtension(filepath)
}

export const isSamePathSync = (
  pathA: string,
  pathB: string,
  isNormalized: boolean = false
): boolean => {
  if (!pathA || !pathB) return false
  const a = isNormalized ? pathA : path.normalize(pathA)
  const b = isNormalized ? pathB : path.normalize(pathB)
  if (a.length !== b.length) {
    return false
  } else if (a === b) {
    return true
  } else if (a.toLowerCase() === b.toLowerCase()) {
    try {
      const fiA = fs.statSync(a)
      const fiB = fs.statSync(b)
      return fiA.ino === fiB.ino
    } catch {
      // Ignore stat errors and fall through.
    }
  }
  return false
}

export const containsPath = (directory: string, pathname: string): boolean => {
  const relative = path.relative(directory, pathname)
  return relative === '' ||
    (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
}

export const isChildOfDirectory = (dir: string, child: string): boolean => {
  if (!dir || !child) return false
  const relative = path.relative(dir, child)
  return !!relative && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

export const checkPathExcludePattern = (pathname: string, patterns: readonly string[]): boolean => {
  if (!pathname || typeof pathname !== 'string') return false
  for (const pattern of patterns) {
    if (minimatch(pathname, pattern, { matchBase: true })) {
      return true
    }
  }
  return false
}
