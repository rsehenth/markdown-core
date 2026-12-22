import type { FileAssociationExtension } from 'common/filesystem/fileFormats'

export type DefaultAppState = 'default' | 'other' | 'none' | 'unknown'

export interface FileAssociationStatusItem {
  ext: FileAssociationExtension
  progId: string
  registered: boolean
  defaultState: DefaultAppState
  currentDefaultProgId: string | null
}

export interface FileAssociationsSnapshot {
  supported: boolean
  canRegister: boolean
  unavailableReason: 'non-windows' | 'unpackaged' | null
  executablePath: string | null
  installerSelection: FileAssociationExtension[] | null
  hasExplicitPreference?: boolean
  items: FileAssociationStatusItem[]
}

export interface FileAssociationRegisterResult {
  ok: boolean
  registered: FileAssociationExtension[]
  unregistered: FileAssociationExtension[]
  error?: string
  snapshot: FileAssociationsSnapshot
}
