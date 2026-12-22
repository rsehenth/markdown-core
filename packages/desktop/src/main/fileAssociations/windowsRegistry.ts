import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import {
  FILE_ASSOCIATION_CATALOG,
  FILE_ASSOCIATION_EXTENSIONS,
  FILE_ASSOCIATION_PROGIDS,
  getAssociationDescriptor,
  normalizeFileAssociationSelection,
  type FileAssociationExtension
} from 'common/filesystem/fileFormats'
import type {
  DefaultAppState,
  FileAssociationRegisterResult,
  FileAssociationStatusItem,
  FileAssociationsSnapshot
} from '@shared/types/fileAssociations'

const execFileAsync = promisify(execFile)

export const REGISTERED_APP_NAME = 'Markdown Core'
export const CAPABILITIES_KEY = 'HKCU\\Software\\MarkdownCore\\Capabilities'
export const CAPABILITIES_ASSOC_KEY = `${CAPABILITIES_KEY}\\FileAssociations`
export const CONFIGURED_EXTENSIONS_VALUE = 'ConfiguredExtensions'
export const REGISTERED_APPS_KEY = 'HKCU\\Software\\RegisteredApplications'
export const APP_CLASSES_KEY = 'HKCU\\Software\\Classes\\Applications\\MarkdownCore.exe'

export const parseConfiguredExtensions = (
  raw: string | null | undefined
): FileAssociationExtension[] => {
  if (!raw || typeof raw !== 'string') return []
  return normalizeFileAssociationSelection(
    raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
  )
}

export const resolveEffectiveFileAssociations = (
  savedInPrefs: readonly string[] | undefined,
  hasExplicitPref: boolean,
  installerSelection: readonly FileAssociationExtension[] | null
): FileAssociationExtension[] => {
  if (hasExplicitPref && Array.isArray(savedInPrefs)) {
    return normalizeFileAssociationSelection(savedInPrefs)
  }
  if (installerSelection !== null) {
    return normalizeFileAssociationSelection(installerSelection)
  }
  return Array.isArray(savedInPrefs)
    ? normalizeFileAssociationSelection(savedInPrefs)
    : ['md']
}

export interface RegistryQueryResult {
  exists: boolean
  value: string | null
}

export interface RegistryRunner {
  queryValue(key: string, valueName: string | null): Promise<RegistryQueryResult>
  addValue(key: string, valueName: string | null, type: string, data: string): Promise<void>
  deleteValue(key: string, valueName: string | null): Promise<void>
  deleteKey(key: string): Promise<void>
  notifyShell(): Promise<void>
}

export interface FileAssociationEnvironment {
  platform: NodeJS.Platform
  isPackaged: boolean
  executablePath: string
  resourcesPath: string
  runner?: RegistryRunner
}

/**
 * Parses `reg.exe query` output for a named value or the single `/ve` result.
 * Returns `{ exists: false, value: null }` if the value line is absent.
 */
export const parseRegQueryValue = (stdout: string, valueName: string | null): RegistryQueryResult => {
  const escaped = valueName?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // `/ve` returns only the unnamed value; its displayed label is localized by Windows.
  const label = valueName === null ? '\\S.*?' : escaped
  const lineRe = new RegExp(`^[ \\t]*${label}[ \\t]+(REG_[A-Z_]+)(?:[ \\t]+(.*))?\\r?$`, 'im')
  const match = lineRe.exec(stdout)
  if (!match) return { exists: false, value: null }
  const type = match[1].toUpperCase()
  const rawData = match[2]?.trim() ?? ''
  if (type === 'REG_NONE') return { exists: true, value: '' }
  return { exists: true, value: rawData }
}

const isSafeRegistryArg = (value: string): boolean => !/[\r\n\0]/.test(value)

// Never permits writing to UserChoice — enforced at the runner boundary too.
const assertNotUserChoiceWrite = (key: string): void => {
  if (/\\userchoice$/i.test(key.trim())) {
    throw new Error('Modifying Windows UserChoice registry keys is prohibited.')
  }
}

export const createWindowsRegistryRunner = (): RegistryRunner => {
  const runReg = async(args: string[]): Promise<{ stdout: string; stderr: string }> => {
    for (const arg of args) {
      if (!isSafeRegistryArg(arg)) throw new Error('Invalid registry argument.')
    }
    return execFileAsync('reg.exe', args, { windowsHide: true, encoding: 'utf8' })
  }

  return {
    async queryValue(key, valueName) {
      const args = valueName === null
        ? ['query', key, '/ve']
        : ['query', key, '/v', valueName]
      try {
        const { stdout } = await runReg(args)
        return parseRegQueryValue(stdout, valueName)
      } catch {
        return { exists: false, value: null }
      }
    },
    async addValue(key, valueName, type, data) {
      assertNotUserChoiceWrite(key)
      const args = valueName === null
        ? ['add', key, '/ve', '/t', type, '/d', data, '/f']
        : ['add', key, '/v', valueName, '/t', type, '/d', data, '/f']
      await runReg(args)
    },
    async deleteValue(key, valueName) {
      assertNotUserChoiceWrite(key)
      try {
        const args = valueName === null
          ? ['delete', key, '/ve', '/f']
          : ['delete', key, '/v', valueName, '/f']
        await runReg(args)
      } catch {
        // Absent value is already unregistered.
      }
    },
    async deleteKey(key) {
      assertNotUserChoiceWrite(key)
      try {
        await runReg(['delete', key, '/f'])
      } catch {
        // Absent key is already removed.
      }
    },
    async notifyShell() {
      // Refresh Explorer file-association cache without shell command strings.
      const script =
        'Add-Type -Namespace Win32 -Name Shell -MemberDefinition "[DllImport(\\"shell32.dll\\")] public static extern void SHChangeNotify(int wEventId, int uFlags, IntPtr dwItem1, IntPtr dwItem2);"; [Win32.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)'
      try {
        await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', script],
          { windowsHide: true, encoding: 'utf8', timeout: 5000 }
        )
      } catch {
        // Best-effort shell cache notification.
      }
    }
  }
}

const buildOpenCommand = (executablePath: string): string => `"${executablePath}" "%1"`

const buildIconLocation = (
  progId: string,
  executablePath: string,
  resourcesPath: string
): string => {
  if (progId === FILE_ASSOCIATION_PROGIDS.markdown) {
    return `${path.join(resourcesPath, 'icons', 'md.ico')},0`
  }
  return `${executablePath},0`
}

const resolveDefaultState = (
  progId: string,
  userChoice: RegistryQueryResult,
  classDefault: RegistryQueryResult
): { defaultState: DefaultAppState; currentDefaultProgId: string | null } => {
  if (userChoice.exists && userChoice.value) {
    const matches = userChoice.value.toLowerCase() === progId.toLowerCase()
    return {
      defaultState: matches ? 'default' : 'other',
      currentDefaultProgId: userChoice.value
    }
  }
  if (userChoice.exists && !userChoice.value) {
    return { defaultState: 'unknown', currentDefaultProgId: null }
  }
  if (classDefault.exists && classDefault.value) {
    const matches = classDefault.value.toLowerCase() === progId.toLowerCase()
    return {
      defaultState: matches ? 'default' : 'other',
      currentDefaultProgId: classDefault.value
    }
  }
  return { defaultState: 'none', currentDefaultProgId: null }
}

const buildUnavailableSnapshot = (
  platform: NodeJS.Platform,
  isPackaged: boolean,
  executablePath: string | null
): FileAssociationsSnapshot => ({
  supported: platform === 'win32',
  canRegister: false,
  unavailableReason: platform !== 'win32' ? 'non-windows' : !isPackaged ? 'unpackaged' : null,
  executablePath,
  installerSelection: null,
  items: FILE_ASSOCIATION_CATALOG.map((item) => ({
    ext: item.ext,
    progId: item.progId,
    registered: false,
    defaultState: 'unknown',
    currentDefaultProgId: null
  }))
})

export const queryFileAssociations = async(
  env: FileAssociationEnvironment
): Promise<FileAssociationsSnapshot> => {
  if (env.platform !== 'win32') {
    return buildUnavailableSnapshot(env.platform, env.isPackaged, null)
  }
  if (!env.isPackaged && !env.runner) {
    return buildUnavailableSnapshot(env.platform, env.isPackaged, env.executablePath)
  }

  const runner = env.runner ?? createWindowsRegistryRunner()
  const progIdCommandExists = new Map<string, boolean>()

  let configuredQuery = await runner.queryValue(CAPABILITIES_KEY, CONFIGURED_EXTENSIONS_VALUE)
  if (!configuredQuery.exists) {
    configuredQuery = await runner.queryValue('HKLM\\Software\\MarkdownCore\\Capabilities', CONFIGURED_EXTENSIONS_VALUE)
  }
  const installerSelection = configuredQuery.exists
    ? parseConfiguredExtensions(configuredQuery.value)
    : null

  await Promise.all(
    Object.values(FILE_ASSOCIATION_PROGIDS).map(async(progId) => {
      const cmd = await runner.queryValue(
        `HKCR\\${progId}\\shell\\open\\command`,
        null
      )
      progIdCommandExists.set(progId, cmd.exists && !!cmd.value)
    })
  )

  const items: FileAssociationStatusItem[] = await Promise.all(
    FILE_ASSOCIATION_CATALOG.map(async(descriptor) => {
      // HKCR is the Windows merged view of per-user and machine class registration.
      const extKey = `HKCR\\.${descriptor.ext}`
      const [openWith, userChoice, classDefault] = await Promise.all([
        runner.queryValue(`${extKey}\\OpenWithProgids`, descriptor.progId),
        runner.queryValue(
          `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.${descriptor.ext}\\UserChoice`,
          'ProgId'
        ),
        runner.queryValue(extKey, null)
      ])

      const registered = openWith.exists && !!progIdCommandExists.get(descriptor.progId)
      const { defaultState, currentDefaultProgId } = resolveDefaultState(
        descriptor.progId,
        userChoice,
        classDefault
      )

      return {
        ext: descriptor.ext,
        progId: descriptor.progId,
        registered,
        defaultState,
        currentDefaultProgId
      }
    })
  )

  return {
    supported: true,
    canRegister: env.isPackaged,
    unavailableReason: env.isPackaged ? null : 'unpackaged',
    executablePath: env.executablePath,
    installerSelection,
    items
  }
}

export const applyFileAssociations = async(
  requestedExtensions: readonly string[],
  env: FileAssociationEnvironment
): Promise<FileAssociationRegisterResult> => {
  const selected = normalizeFileAssociationSelection(requestedExtensions)

  if (env.platform !== 'win32' || !env.isPackaged) {
    const snapshot = buildUnavailableSnapshot(env.platform, env.isPackaged, env.executablePath)
    return {
      ok: false,
      registered: [],
      unregistered: [],
      error: env.platform !== 'win32' ? 'non-windows' : 'unpackaged',
      snapshot
    }
  }

  const runner = env.runner ?? createWindowsRegistryRunner()
  const selectedSet = new Set<FileAssociationExtension>(selected)
  const openCommand = buildOpenCommand(env.executablePath)
  const activeProgIds = new Set<string>()
  const registered: FileAssociationExtension[] = []
  const unregistered: FileAssociationExtension[] = []

  // Collect ProgIds still needed by at least one selected extension.
  for (const ext of selected) {
    activeProgIds.add(getAssociationDescriptor(ext).progId)
  }

  // Register ProgId entries only for formats with at least one selected extension.
  for (const progId of Object.values(FILE_ASSOCIATION_PROGIDS)) {
    const progIdKey = `HKCU\\Software\\Classes\\${progId}`
    if (activeProgIds.has(progId)) {
      const sample = FILE_ASSOCIATION_CATALOG.find((item) => item.progId === progId)
      if (!sample) continue
      await runner.addValue(progIdKey, null, 'REG_SZ', sample.progIdDescription)
      await runner.addValue(
        `${progIdKey}\\DefaultIcon`,
        null,
        'REG_EXPAND_SZ',
        buildIconLocation(progId, env.executablePath, env.resourcesPath)
      )
      await runner.addValue(`${progIdKey}\\shell\\open\\command`, null, 'REG_SZ', openCommand)
    } else {
      await runner.deleteKey(progIdKey)
    }
  }

  if (selected.length > 0) {
    await runner.addValue(APP_CLASSES_KEY, 'FriendlyAppName', 'REG_SZ', REGISTERED_APP_NAME)
    await runner.addValue(`${APP_CLASSES_KEY}\\shell\\open\\command`, null, 'REG_SZ', openCommand)
    await runner.addValue(CAPABILITIES_KEY, 'ApplicationName', 'REG_SZ', REGISTERED_APP_NAME)
    await runner.addValue(
      CAPABILITIES_KEY,
      'ApplicationDescription',
      'REG_SZ',
      'Markdown, plain text and configuration document editor'
    )
    await runner.addValue(
      REGISTERED_APPS_KEY,
      REGISTERED_APP_NAME,
      'REG_SZ',
      'Software\\MarkdownCore\\Capabilities'
    )
    await runner.addValue(
      CAPABILITIES_KEY,
      CONFIGURED_EXTENSIONS_VALUE,
      'REG_SZ',
      selected.join(',')
    )
  } else {
    await runner.deleteValue(REGISTERED_APPS_KEY, REGISTERED_APP_NAME)
    await runner.deleteKey(CAPABILITIES_KEY)
    await runner.deleteKey(APP_CLASSES_KEY)
  }

  for (const ext of FILE_ASSOCIATION_EXTENSIONS) {
    const descriptor = getAssociationDescriptor(ext)
    const extKey = `HKCU\\Software\\Classes\\.${ext}`
    if (selectedSet.has(ext)) {
      // Register as an available handler without overwriting an existing app's default.
      await runner.addValue(`${extKey}\\OpenWithProgids`, descriptor.progId, 'REG_NONE', '')
      await runner.addValue(CAPABILITIES_ASSOC_KEY, `.${ext}`, 'REG_SZ', descriptor.progId)
      await runner.addValue(`${APP_CLASSES_KEY}\\SupportedTypes`, `.${ext}`, 'REG_SZ', '')
      registered.push(ext)
    } else {
      await runner.deleteValue(`${extKey}\\OpenWithProgids`, descriptor.progId)
      const currentDefault = await runner.queryValue(extKey, null)
      if (currentDefault.exists && currentDefault.value?.toLowerCase() === descriptor.progId.toLowerCase()) {
        await runner.deleteValue(extKey, null)
      }
      await runner.deleteValue(CAPABILITIES_ASSOC_KEY, `.${ext}`)
      await runner.deleteValue(`${APP_CLASSES_KEY}\\SupportedTypes`, `.${ext}`)
      unregistered.push(ext)
    }
  }

  await runner.notifyShell()
  const snapshot = await queryFileAssociations(env)

  return {
    ok: true,
    registered,
    unregistered,
    snapshot
  }
}
