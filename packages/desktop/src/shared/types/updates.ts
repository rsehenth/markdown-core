export type UpdateKind = 'nsis' | 'portable' | 'zip'
export type UpdatePhase =
  | 'idle' | 'disabled' | 'checking' | 'current' | 'no-release' | 'available'
  | 'downloading' | 'verifying' | 'ready' | 'installing' | 'canceled' | 'error'
export type UpdateError =
  | 'network' | 'rate-limit' | 'release' | 'signature' | 'incompatible'
  | 'integrity' | 'authenticode' | 'storage' | 'install'

export interface UpdateSnapshot {
  installedVersion: string
  kind: UpdateKind | null
  phase: UpdatePhase
  lastChecked: number | null
  availableVersion: string | null
  notes: string
  manifestVerified: boolean
  integrityVerified: boolean
  authenticodeVerified: boolean
  percent: number
  error: UpdateError | null
}
