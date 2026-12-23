import path from 'node:path'
import { existsSync } from 'node:fs'
import { app } from 'electron'
import type { UpdateTarget } from '@shared/types/updates'
import { publisherKey, stableVersion } from '../../common/updates/manifest'

// Owner-approved public SPKI from the Markdown Core custody record.
export const trust = {
  manifestSpki: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEH6V4Bc2ysltRv6h0Aqpd6C29U3LrwYrv0qhpM9vhu24yPlbQPRxcb7GStXYIlQ8O42SMxGiaaFclQ0yC60obbg=='
}

// Enable only after owner homologation of Developer ID signed and notarized packages.
const macUpdatesApproved: boolean = false

const absolutePath = (file: string | undefined): string | undefined => {
  if (file && path.isAbsolute(file)) return file
}

export const executableDir = (): string | undefined => {
  if (app.isPackaged && process.platform === 'win32') return absolutePath(process.env.PORTABLE_EXECUTABLE_DIR)
}

export function updateTarget(
  host: Pick<NodeJS.Process, 'arch' | 'env' | 'platform' | 'resourcesPath'> = process,
  packaged = app.isPackaged
): UpdateTarget | null {
  const { arch, env, platform, resourcesPath } = host
  if (!packaged || (arch !== 'x64' && arch !== 'arm64')) return null

  if (platform === 'win32') {
    const kind = absolutePath(env.PORTABLE_EXECUTABLE_DIR) ? 'portable' :
      existsSync(path.join(resourcesPath, 'markdown-core-nsis')) ? 'nsis' : 'zip'
    return { platform, arch, kind }
  }
  if (platform === 'linux' && arch === 'x64') {
    if (existsSync(path.join(resourcesPath, 'markdown-core-deb'))) return { platform, arch, kind: 'deb' }
    // A process launched by another AppImage can inherit its environment.
    const appDir = absolutePath(env.APPDIR)
    if (appDir && absolutePath(env.APPIMAGE) && path.join(appDir, 'resources') === resourcesPath)
      return { platform, arch, kind: 'appimage' }
  }
  if (platform === 'darwin') return { platform, arch, kind: 'dmg' }
  return null
}

export function supportsUpdates(target: UpdateTarget | null, version: string): boolean {
  if (!target || !stableVersion.test(version) || (target.platform === 'darwin' && !macUpdatesApproved)) return false
  try {
    publisherKey(trust.manifestSpki)
    return true
  } catch {
    return false
  }
}
