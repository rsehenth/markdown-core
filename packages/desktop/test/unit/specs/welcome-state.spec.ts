import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readDebInstallId, readInstallId, WelcomeState } from '../../../src/main/app/welcomeState'

vi.mock('electron-log', () => ({ default: { warn: vi.fn() } }))

const directories: string[] = []
const profile = (): string => {
  const directory = mkdtempSync(join(tmpdir(), 'mc-welcome-state-'))
  directories.push(directory)
  return directory
}
afterEach(() =>
  directories.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true }))
)

const window = (): { isDestroyed: () => boolean; closed: boolean } => ({
  closed: false,
  isDestroyed() {
    return this.closed
  }
})

/** One application start: what the automatic offer returns, then an optional dismissal. */
const start = (
  userDataPath: string,
  { version = '1.1.0', installId = 'a', hadProfile = true, dismiss = true } = {}
) => {
  const state = new WelcomeState({ userDataPath, version, installId, hadProfile })
  const first = window()
  const offer = state.claim(first, false)
  if (dismiss) state.dismiss(first)
  return offer
}

describe('welcome guide state', () => {
  it('is due after an installation and not on the following starts', () => {
    const data = profile()
    expect(start(data, { hadProfile: false })).toEqual({ update: false, version: '1.1.0' })
    expect(start(data)).toBeNull()
  })

  it('is due again after reinstalling the same version', () => {
    const data = profile()
    start(data, { hadProfile: false })
    expect(start(data, { installId: 'b' })).toEqual({ update: false, version: '1.1.0' })
    expect(start(data, { installId: 'b' })).toBeNull()
  })

  it('is due after every version change, as an update', () => {
    const data = profile()
    start(data, { hadProfile: false })
    expect(start(data, { version: '1.2.0', installId: 'b' })).toEqual({
      update: true,
      version: '1.2.0'
    })
    expect(start(data, { version: '1.2.0', installId: 'b' })).toBeNull()
  })

  it('treats a profile without a record as an update from an earlier release', () => {
    expect(start(profile())).toEqual({ update: true, version: '1.1.0' })
  })

  it('stays due, and stays a new install, until it is dismissed', () => {
    const data = profile()
    start(data, { hadProfile: false, dismiss: false })
    expect(start(data, { dismiss: false })).toEqual({ update: false, version: '1.1.0' })
  })

  it('follows only the version without an installer, keeping the installed id', () => {
    const data = profile()
    start(data, { hadProfile: false })
    expect(start(data, { installId: '' })).toBeNull()
    expect(start(data, { installId: '', version: '1.2.0' })?.update).toBe(true)
    // The installed copy of that version is still the same installation.
    expect(start(data, { version: '1.2.0' })).toBeNull()
  })

  it('shows again when the record is damaged', () => {
    const data = profile()
    writeFileSync(join(data, 'welcome-state.json'), '{')
    expect(start(data)).not.toBeNull()
    expect(start(data)).toBeNull()
  })

  it('lets only one window show the guide at a time', () => {
    const state = new WelcomeState({
      userDataPath: profile(),
      version: '1.1.0',
      installId: 'a',
      hadProfile: false
    })
    const first = window()
    const second = window()
    expect(state.claim(first, false)).not.toBeNull()
    expect(state.claim(second, false)).toBeNull()
    expect(state.claim(second, true)).toBeNull()
    // A reloaded renderer is the same window.
    expect(state.claim(first, false)).not.toBeNull()
    state.dismiss(second)
    expect(state.holder).toBe(first)
    first.closed = true
    expect(state.claim(second, false)).not.toBeNull()
    state.dismiss(second)
    expect(state.claim(window(), false)).toBeNull()
    expect(state.claim(window(), true)).not.toBeNull()
  })

  it('reads the installer id, and none where there is no installer', () => {
    const resources = profile()
    expect(readInstallId(resources)).toBe('')
    writeFileSync(join(resources, 'markdown-core-nsis'), '{ABC}')
    expect(readInstallId(resources)).toBe('{ABC}')
  })

  it('reads the DEB installation id separately from the Windows installer marker', () => {
    const resources = profile()
    expect(readDebInstallId(resources)).toBe('')
    writeFileSync(join(resources, 'markdown-core-nsis'), '{WIN}')
    writeFileSync(join(resources, 'markdown-core-deb'), 'deb-id\n')
    expect(readDebInstallId(resources)).toBe('deb-id')
    expect(readInstallId(resources)).toBe('{WIN}')
  })
})
