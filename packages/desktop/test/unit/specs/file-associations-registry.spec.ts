import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { FILE_ASSOCIATION_CATALOG } from 'common/filesystem/fileFormats'
import {
  APP_CLASSES_KEY,
  CAPABILITIES_ASSOC_KEY,
  CAPABILITIES_KEY,
  CONFIGURED_EXTENSIONS_VALUE,
  REGISTERED_APP_NAME,
  REGISTERED_APPS_KEY,
  applyFileAssociations,
  parseConfiguredExtensions,
  parseRegQueryValue,
  queryFileAssociations,
  resolveEffectiveFileAssociations,
  type RegistryQueryResult,
  type RegistryRunner
} from '../../../src/main/fileAssociations/windowsRegistry'

function createMemoryRegistry() {
  const keys = new Map<string, Map<string, { type: string; data: string }>>()
  const keyName = (key: string) => key.toLowerCase()
  const valName = (name: string | null) => (name === null ? '__default__' : name.toLowerCase())
  let shellNotifications = 0

  const runner: RegistryRunner = {
    async queryValue(key, name): Promise<RegistryQueryResult> {
      const path = keyName(key)
      const sources = path.startsWith('hkcr\\')
        ? [path, path.replace('hkcr\\', 'hkcu\\software\\classes\\'), path.replace('hkcr\\', 'hklm\\software\\classes\\')]
        : [path]
      const entry = sources.map((source) => keys.get(source)?.get(valName(name))).find(Boolean)
      if (!entry) return { exists: false, value: null }
      return { exists: true, value: entry.type === 'REG_NONE' ? '' : entry.data }
    },
    async addValue(key, name, type, data) {
      if (/\\userchoice$/i.test(key)) throw new Error('UserChoice write forbidden')
      const k = keyName(key)
      let map = keys.get(k)
      if (!map) {
        map = new Map()
        keys.set(k, map)
      }
      map.set(valName(name), { type, data })
    },
    async deleteValue(key, name) {
      if (/\\userchoice$/i.test(key)) throw new Error('UserChoice write forbidden')
      keys.get(keyName(key))?.delete(valName(name))
    },
    async deleteKey(key) {
      if (/\\userchoice$/i.test(key)) throw new Error('UserChoice write forbidden')
      const prefix = keyName(key)
      for (const existing of [...keys.keys()]) {
        if (existing === prefix || existing.startsWith(`${prefix}\\`)) keys.delete(existing)
      }
    },
    async notifyShell() {
      shellNotifications++
    }
  }

  return {
    keys,
    runner,
    notifications: () => shellNotifications,
    seed(key: string, name: string | null, type: string, data: string) {
      const k = keyName(key)
      let map = keys.get(k)
      if (!map) {
        map = new Map()
        keys.set(k, map)
      }
      map.set(valName(name), { type, data })
    }
  }
}

describe('Windows file association registry service (mocked)', () => {
  it('parses reg.exe query lines for default, string and REG_NONE values', () => {
    expect(parseRegQueryValue('    (Default)    REG_SZ    MarkdownCore.Document\r\n', null)).toEqual({
      exists: true,
      value: 'MarkdownCore.Document'
    })
    expect(parseRegQueryValue('    (padrão)    REG_SZ    C:\\Program Files\\MarkdownCore.exe\r\n', null)).toEqual({
      exists: true,
      value: 'C:\\Program Files\\MarkdownCore.exe'
    })
    expect(parseRegQueryValue('    MarkdownCore.Document    REG_NONE\r\n', 'MarkdownCore.Document')).toEqual({
      exists: true,
      value: ''
    })
    expect(parseRegQueryValue('    ProgId    REG_SZ    VSCode.md\r\n', 'ProgId')).toEqual({
      exists: true,
      value: 'VSCode.md'
    })
    expect(parseRegQueryValue('', 'ProgId')).toEqual({ exists: false, value: null })
  })

  it('reports effective machine registrations separately from user defaults', async() => {
    const reg = createMemoryRegistry()
    reg.seed('HKLM\\Software\\MarkdownCore\\Capabilities', CONFIGURED_EXTENSIONS_VALUE, 'REG_SZ', 'md')
    reg.seed('HKLM\\Software\\Classes\\.md\\OpenWithProgids', 'MarkdownCore.Document', 'REG_NONE', '')
    reg.seed('HKLM\\Software\\Classes\\MarkdownCore.Document\\shell\\open\\command', null, 'REG_SZ', 'machine command')
    reg.seed('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.md\\UserChoice', 'ProgId', 'REG_SZ', 'Other.Editor')
    const env = { platform: 'win32' as const, isPackaged: true, executablePath: 'app.exe', resourcesPath: 'resources', runner: reg.runner }
    const status = await queryFileAssociations(env)
    expect(status.installerSelection).toEqual(['md'])
    expect(status.items.find((item) => item.ext === 'md')).toMatchObject({ registered: true, defaultState: 'other', currentDefaultProgId: 'Other.Editor' })
    reg.seed('HKCU\\Software\\Classes\\MarkdownCore.Document\\shell\\open\\command', null, 'REG_SZ', '')
    expect((await queryFileAssociations(env)).items.find((item) => item.ext === 'md')?.registered).toBe(false)
  })

  it('registers selected handlers with quoted paths without modifying UserChoice or other apps', async() => {
    const reg = createMemoryRegistry()
    // Simulate another editor already pinned as default for .md and listed in OpenWithProgids.
    reg.seed('HKCU\\Software\\Classes\\.md\\OpenWithProgids', 'VSCode.md', 'REG_NONE', '')
    reg.seed(
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.md\\UserChoice',
      'ProgId',
      'REG_SZ',
      'VSCode.md'
    )

    const env = {
      platform: 'win32' as const,
      isPackaged: true,
      executablePath: 'C:\\Program Files\\Markdown Core\\MarkdownCore.exe',
      resourcesPath: 'C:\\Program Files\\Markdown Core\\resources',
      runner: reg.runner
    }

    const result = await applyFileAssociations(['md', 'txt', 'ini'], env)
    expect(result.ok).toBe(true)
    expect(result.registered).toEqual(['md', 'txt', 'ini'])
    expect(reg.notifications()).toBe(1)

    // Open command is always quoted.
    expect(
      await reg.runner.queryValue('HKCU\\Software\\Classes\\MarkdownCore.Document\\shell\\open\\command', null)
    ).toEqual({ exists: true, value: '"C:\\Program Files\\Markdown Core\\MarkdownCore.exe" "%1"' })

    // Every registered type shows the document icon; the executable keeps the app logo.
    for (const progId of ['Document', 'PlainText', 'Config']) {
      expect(
        await reg.runner.queryValue(`HKCU\\Software\\Classes\\MarkdownCore.${progId}\\DefaultIcon`, null)
      ).toEqual({ exists: true, value: 'C:\\Program Files\\Markdown Core\\resources\\icons\\md.ico,0' })
    }

    // Other app remains registered AND default!
    expect(
      await reg.runner.queryValue('HKCU\\Software\\Classes\\.md\\OpenWithProgids', 'VSCode.md')
    ).toEqual({ exists: true, value: '' })
    const mdItem = result.snapshot.items.find((i) => i.ext === 'md')!
    expect(mdItem.registered).toBe(true)
    expect(mdItem.defaultState).toBe('other')
    expect(mdItem.currentDefaultProgId).toBe('VSCode.md')

    // Registered in Capabilities & RegisteredApplications.
    expect(
      await reg.runner.queryValue(REGISTERED_APPS_KEY, REGISTERED_APP_NAME)
    ).toEqual({ exists: true, value: 'Software\\MarkdownCore\\Capabilities' })
    expect(
      await reg.runner.queryValue(CAPABILITIES_ASSOC_KEY, '.ini')
    ).toEqual({ exists: true, value: 'MarkdownCore.Config' })

    // Unselected format (.log) stays unregistered.
    expect(result.snapshot.items.find((i) => i.ext === 'log')!.registered).toBe(false)

    // Deselecting all cleans up only Markdown Core's entries and keeps VSCode intact.
    const cleared = await applyFileAssociations([], env)
    expect(cleared.ok).toBe(true)
    expect(await reg.runner.queryValue(APP_CLASSES_KEY, 'FriendlyAppName')).toEqual({
      exists: false,
      value: null
    })
    expect(await reg.runner.queryValue(REGISTERED_APPS_KEY, REGISTERED_APP_NAME)).toEqual({
      exists: false,
      value: null
    })
    expect(
      await reg.runner.queryValue('HKCU\\Software\\Classes\\.md\\OpenWithProgids', 'VSCode.md')
    ).toEqual({ exists: true, value: '' })
  })

  it('refuses to write to the real registry when unpackaged or non-Windows', async() => {
    const reg = createMemoryRegistry()
    const unpackaged = await applyFileAssociations(['md'], {
      platform: 'win32',
      isPackaged: false,
      executablePath: 'electron.exe',
      resourcesPath: 'resources',
      runner: reg.runner
    })
    expect(unpackaged.ok).toBe(false)
    expect(unpackaged.error).toBe('unpackaged')
    expect(reg.keys.size).toBe(0)

    const status = await queryFileAssociations({
      platform: 'linux',
      isPackaged: true,
      executablePath: '/app/markdown-core',
      resourcesPath: '/app/resources',
      runner: reg.runner
    })
    expect(status.supported).toBe(false)
    expect(status.canRegister).toBe(false)
  })

  it('syncs installer ConfiguredExtensions with first-run preferences without overriding explicit user choices', async() => {
    const reg = createMemoryRegistry()
    reg.seed(CAPABILITIES_KEY, CONFIGURED_EXTENSIONS_VALUE, 'REG_SZ', 'md,txt,ini')

    expect(parseConfiguredExtensions('md, txt, exe, ini')).toEqual(['md', 'txt', 'ini'])
    expect(parseConfiguredExtensions('')).toEqual([])

    const snapshot = await queryFileAssociations({
      platform: 'win32',
      isPackaged: true,
      executablePath: 'C:\\Program Files\\Markdown Core\\MarkdownCore.exe',
      resourcesPath: 'C:\\Program Files\\Markdown Core\\resources',
      runner: reg.runner
    })
    expect(snapshot.installerSelection).toEqual(['md', 'txt', 'ini'])

    // Fresh profile inherits installer choice.
    expect(resolveEffectiveFileAssociations(['md'], false, snapshot.installerSelection)).toEqual([
      'md', 'txt', 'ini'
    ])
    // Installer with all unchecked (including .md) is honored on fresh profile.
    expect(resolveEffectiveFileAssociations(['md'], false, [])).toEqual([])
    // Explicit user preference in preferences.json always takes precedence.
    expect(resolveEffectiveFileAssociations(['md', 'log'], true, snapshot.installerSelection)).toEqual([
      'md', 'log'
    ])
  })
})

describe('macOS document types (electron-builder.yml)', () => {
  const config = fs.readFileSync(path.join(__dirname, '../../../electron-builder.yml'), 'utf8')
  const mac = config.slice(config.search(/^mac:/m), config.search(/^dmg:/m))

  it('declares every supported format without claiming the default application', () => {
    const lists = [...mac.matchAll(/- ext: \[([^\]]+)\]/g)]
    const declared = lists.flatMap((match) => match[1].split(',').map((ext) => ext.trim()))
    expect(declared).toEqual(expect.arrayContaining(FILE_ASSOCIATION_CATALOG.map((item) => item.ext)))
    expect(mac.match(/rank: Alternate/g)).toHaveLength(lists.length)
    expect(mac.match(/- ext:/g)).toHaveLength(lists.length)
  })
})
