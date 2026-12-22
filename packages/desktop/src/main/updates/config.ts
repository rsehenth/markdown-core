import path from 'node:path'
import { existsSync } from 'node:fs'
import { app } from 'electron'
import type { UpdateKind } from '@shared/types/updates'
import { architectures, publisherKey, sha256Pattern, stableVersion, type UpdateArch } from '../../common/updates/manifest'

// Fill from the independently confirmed Markdown Core custody record before a production build.
export const trust: { manifestSpki: string; windowsSignerSha256: string } = {
  manifestSpki: '',
  windowsSignerSha256: ''
}

export const executableDir = (): string | undefined => {
  if (!app.isPackaged || process.platform !== 'win32') return
  const dir = process.env.PORTABLE_EXECUTABLE_DIR
  if (dir && path.isAbsolute(dir)) return dir
}

export function updateKind(): UpdateKind | null {
  if (!app.isPackaged || process.platform !== 'win32' || !architectures.includes(process.arch as UpdateArch))
    return null
  if (executableDir()) return 'portable'
  return existsSync(path.join(process.resourcesPath, 'markdown-core-nsis')) ? 'nsis' : 'zip'
}

export function supportsUpdates(kind: UpdateKind | null, version: string): boolean {
  if (!kind || !stableVersion.test(version) || !sha256Pattern.test(trust.windowsSignerSha256)) return false
  try {
    publisherKey(trust.manifestSpki)
    return true
  } catch {
    return false
  }
}
