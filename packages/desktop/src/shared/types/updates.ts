export type UpdatePlatform = 'win32' | 'linux' | 'darwin'
export type UpdateArch = 'x64' | 'arm64'
export type UpdateKind = 'nsis' | 'portable' | 'zip' | 'appimage' | 'deb' | 'dmg'

export interface UpdateTarget {
  platform: UpdatePlatform
  arch: UpdateArch
  kind: UpdateKind
}
export type UpdatePhase =
  | 'idle' | 'disabled' | 'checking' | 'current' | 'no-release' | 'available'
  | 'downloading' | 'verifying' | 'ready' | 'installing' | 'canceled' | 'error'
export type UpdateError =
  | 'network' | 'rate-limit' | 'release' | 'signature' | 'incompatible'
  | 'integrity' | 'storage' | 'install' | 'handoff'

export interface UpdateSnapshot {
  installedVersion: string
  platform: NodeJS.Platform
  arch: string
  kind: UpdateKind | null
  phase: UpdatePhase
  lastChecked: number | null
  availableVersion: string | null
  notes: string
  manifestVerified: boolean
  integrityVerified: boolean
  percent: number
  error: UpdateError | null
}
