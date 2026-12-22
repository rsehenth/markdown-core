import path from 'node:path'
import { existsSync } from 'node:fs'
import { app } from 'electron'
import type { UpdateKind } from '@shared/types/updates'
import { architectures, publisherKey, stableVersion, type UpdateArch } from '../../common/updates/manifest'

// Owner-approved public SPKI from the Markdown Core custody record.
export const trust = {
  manifestSpki: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEH6V4Bc2ysltRv6h0Aqpd6C29U3LrwYrv0qhpM9vhu24yPlbQPRxcb7GStXYIlQ8O42SMxGiaaFclQ0yC60obbg=='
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
  if (!kind || !stableVersion.test(version)) return false
  try {
    publisherKey(trust.manifestSpki)
    return true
  } catch {
    return false
  }
}
