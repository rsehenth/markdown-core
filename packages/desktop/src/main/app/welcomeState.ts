import { readFileSync } from 'node:fs'
import path from 'node:path'
import log from 'electron-log'
import { sync as writeAtomic } from 'write-file-atomic'
import type { WelcomeOffer } from '@shared/types/ipc'

const readMarker = (resourcesPath: string, name: string): string => {
  try {
    return readFileSync(path.join(resourcesPath, name), 'utf8').trim()
  } catch {
    return ''
  }
}

/** The NSIS installer writes a new id here on every install; other builds have none. */
export const readInstallId = (resourcesPath: string): string =>
  readMarker(resourcesPath, 'markdown-core-nsis')

/** The DEB post-install script writes a new id here on every install or upgrade. */
export const readDebInstallId = (resourcesPath: string): string =>
  readMarker(resourcesPath, 'markdown-core-deb')

/** The version and installation the guide was last dismissed for. */
interface Dismissed {
  version?: string
  installId?: string
}

interface Holder {
  isDestroyed(): boolean
}

/** Decides when the welcome guide is due and lets one window at a time show it. */
export class WelcomeState<T extends Holder = Holder> {
  holder: T | null = null
  private readonly _file: string
  private readonly _version: string
  private readonly _installId: string
  private _dismissed: Dismissed | null = null
  private _due: boolean
  private readonly _update: boolean

  constructor(options: {
    userDataPath: string
    version: string
    installId: string
    hadProfile: boolean
  }) {
    const { userDataPath, version, installId, hadProfile } = options
    this._file = path.join(userDataPath, 'welcome-state.json')
    this._version = version
    this._installId = installId
    try {
      const stored: unknown = JSON.parse(readFileSync(this._file, 'utf8'))
      if (stored && typeof stored === 'object') this._dismissed = stored as Dismissed
    } catch {
      // Absent or damaged: the guide is shown again and the file rewritten.
    }
    // A new profile is marked at once, so a guide left open is not later read as an update.
    if (!this._dismissed && !hadProfile) this._store((this._dismissed = {}))

    const seen = this._dismissed
    this._due = seen?.version !== version || (!!installId && seen.installId !== installId)
    // No record on an existing profile means it comes from a release without one.
    this._update = !seen || (!!seen.version && seen.version !== version)
  }

  claim(window: T, manual: boolean): WelcomeOffer | null {
    if (!manual && !this._due) return null
    if (this.holder && this.holder !== window && !this.holder.isDestroyed()) return null
    this.holder = window
    return { update: this._update, version: this._version }
  }

  dismiss(window: T): void {
    if (window !== this.holder) return
    this.holder = null
    this._due = false
    // A copy without an installer keeps the installed one's id, so it is not re-prompted.
    this._dismissed = {
      version: this._version,
      installId: this._installId || this._dismissed?.installId
    }
    this._store(this._dismissed)
  }

  private _store(value: Dismissed): void {
    try {
      writeAtomic(this._file, JSON.stringify(value), { encoding: 'utf8' })
    } catch (error) {
      log.warn('Welcome state not saved:', error)
    }
  }
}
