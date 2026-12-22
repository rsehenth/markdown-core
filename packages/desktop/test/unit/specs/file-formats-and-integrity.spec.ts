import { afterEach, describe, expect, it } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import iconv from 'iconv-lite'
import {
  DEFAULT_FILE_ASSOCIATIONS,
  FILE_ASSOCIATION_EXTENSIONS,
  detectConfigSyntaxMode,
  getDocumentFormat,
  hasSupportedDocumentExtension,
  normalizeFileAssociationSelection
} from '../../../src/common/filesystem/fileFormats'
import {
  detectMixedLineEndings,
  fileHasMixedLineEndings,
  loadMarkdownFile,
  normalizeCliMarkdownPath,
  writeMarkdownFile
} from '../../../src/main/filesystem/markdown'
import { PreferenceFile } from '../../../src/main/preferences/preferenceFile'
import { isLikelyBinaryBuffer, detectBomEncoding } from '../../../src/main/filesystem/encoding'

const tempDirs: string[] = []
const makeTempDir = async(): Promise<string> => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mc-stage08a-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()!
    await fs.rm(dir, { recursive: true, force: true })
  }
})

describe('Stage 08A file formats and document integrity', () => {
  it('exposes the exact 11 file-association extensions with .md as primary default', () => {
    expect(FILE_ASSOCIATION_EXTENSIONS).toEqual([
      'md', 'markdown', 'mdown', 'mkd', 'mkdn',
      'txt', 'text', 'log',
      'ini', 'cfg', 'conf'
    ])
    expect(DEFAULT_FILE_ASSOCIATIONS).toEqual(['md'])
    expect(normalizeFileAssociationSelection(['conf', '.MD', 'exe', 'bat', 'txt', 'md'])).toEqual([
      'md', 'txt', 'conf'
    ])
  })

  it('classifies markdown, plain text, log and config formats without misrouting .txt', () => {
    for (const ext of ['md', 'markdown', 'mdown', 'mkd', 'mkdn']) {
      expect(getDocumentFormat(`doc.${ext}`).usesMarkdownEngine).toBe(true)
    }
    for (const ext of ['txt', 'text', 'log']) {
      const fmt = getDocumentFormat(`sample.${ext}`)
      expect(fmt.kind).toBe('plaintext')
      expect(fmt.usesMarkdownEngine).toBe(false)
    }
    for (const ext of ['ini', 'cfg', 'conf']) {
      const fmt = getDocumentFormat(`settings.${ext}`)
      expect(fmt.kind).toBe('config')
      expect(fmt.usesMarkdownEngine).toBe(false)
    }
    expect(hasSupportedDocumentExtension('run.exe')).toBe(false)
    expect(hasSupportedDocumentExtension('script.ps1')).toBe(false)
    expect(hasSupportedDocumentExtension('notes.txt ')).toBe(true)
  })

  it('highlights reliable INI/config files and falls back to plain text on ambiguous content', () => {
    const ini = '[database]\nhost = localhost\nport = 5432\n; comment\n# hash comment\n'
    expect(detectConfigSyntaxMode(ini)).toBe('properties')

    const nginxLike = 'server {\n  listen 80;\n  location / {\n    root /var/www;\n  }\n}\n'
    expect(detectConfigSyntaxMode(nginxLike)).toBeNull()

    const prose = 'This is just a plain configuration note.\nNothing key-value here.\n'
    expect(detectConfigSyntaxMode(prose)).toBeNull()
    expect(detectConfigSyntaxMode('')).toBeNull()
  })

  it('preserves content, indentation, whitespace, CRLF/LF, extension and BOM on save', async() => {
    const dir = await makeTempDir()
    const filePath = path.join(dir, 'relatório ações com espaços.ini')
    const content = '[section]\r\n  indented = value   \r\nempty =\r\n\r\n'
    const rawBuffer = iconv.encode(content, 'utf8', { addBOM: true })
    await fs.writeFile(filePath, rawBuffer)

    const loaded = await loadMarkdownFile(filePath, 'lf', true, 2, false)
    expect(loaded.encoding).toEqual({ encoding: 'utf8', isBom: true })
    expect(loaded.lineEnding).toBe('crlf')
    expect(loaded.adjustLineEndingOnSave).toBe(true)
    expect(loaded.trimTrailingNewline).toBe(3)

    await writeMarkdownFile(filePath, loaded.markdown, {
      encoding: loaded.encoding,
      lineEnding: loaded.lineEnding,
      adjustLineEndingOnSave: loaded.adjustLineEndingOnSave
    })

    const savedBytes = await fs.readFile(filePath)
    expect(savedBytes.equals(rawBuffer)).toBe(true)
  })

  it('detects UTF-32 BOM before UTF-16 LE BOM and rejects binary content', async() => {
    expect(detectBomEncoding(Buffer.from([0xff, 0xfe, 0x00, 0x00, 0x41, 0x00, 0x00, 0x00]))).toEqual({
      encoding: 'utf32le',
      isBom: true
    })
    expect(detectBomEncoding(Buffer.from([0x00, 0x00, 0xfe, 0xff, 0x00, 0x00, 0x00, 0x41]))).toEqual({
      encoding: 'utf32be',
      isBom: true
    })
    expect(isLikelyBinaryBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]))).toBe(true)
    expect(isLikelyBinaryBuffer(Buffer.from([0xff, 0xfe, 0x41, 0x00]))).toBe(false)

    const dir = await makeTempDir()
    const binPath = path.join(dir, 'fake.txt')
    await fs.writeFile(binPath, Buffer.from([0x41, 0x42, 0x00, 0x43, 0x44]))
    await expect(loadMarkdownFile(binPath, 'lf')).rejects.toMatchObject({ name: 'BinaryFileError' })
  })

  it('activates Unicode and space-containing paths and rejects executables', async() => {
    const dir = await makeTempDir()
    const nested = path.join(dir, 'pasta com espaços — 日本語')
    await fs.mkdir(nested, { recursive: true })
    const doc = path.join(nested, 'log sistema 2026.log')
    await fs.writeFile(doc, 'INFO ok\n')
    const exe = path.join(nested, 'command.bat')
    await fs.writeFile(exe, '@echo off\n')

    expect(normalizeCliMarkdownPath(doc)).toEqual({ isDir: false, path: doc })
    expect(normalizeCliMarkdownPath(exe)).toBeNull()
  })

  it('persists fileAssociations selections and rejects invalid extensions in PreferenceFile', async() => {
    const dir = await makeTempDir()
    const pref = new PreferenceFile(dir)
    expect(pref.get().fileAssociations).toEqual(['md'])

    const ok = pref.update({ fileAssociations: ['md', 'txt', 'ini'] })
    expect(ok.status).toBe('persisted')
    expect(pref.get().fileAssociations).toEqual(['md', 'txt', 'ini'])

    const bad = pref.update({ fileAssociations: ['md', 'exe'] })
    expect(bad).toEqual({ status: 'failed', reason: 'invalid-data' })
    expect(pref.get().fileAssociations).toEqual(['md', 'txt', 'ini'])
  })

  it('detects mixed line endings and rejects incompatible encodings before modifying files', async() => {
    expect(detectMixedLineEndings('a\r\nb\nc\n')).toBe(true)
    expect(detectMixedLineEndings('a\r\nb\r\n')).toBe(false)
    expect(detectMixedLineEndings('a\nb\n')).toBe(false)

    const dir = await makeTempDir()
    const mixedPath = path.join(dir, 'mixed.txt')
    await fs.writeFile(mixedPath, 'line1\r\nline2\nline3\r\n', 'utf8')
    const mixedCheck = await fileHasMixedLineEndings(mixedPath, true)
    expect(mixedCheck.mixed).toBe(true)

    // Invalid UTF-8 bytes with autoGuessEncoding=false must fail with IncompatibleEncodingError.
    const badUtf8Path = path.join(dir, 'invalid-utf8.txt')
    await fs.writeFile(badUtf8Path, Buffer.from([0x61, 0xff, 0xfe, 0x62]))
    await expect(loadMarkdownFile(badUtf8Path, 'lf', false)).rejects.toMatchObject({
      name: 'IncompatibleEncodingError'
    })
  })
})
