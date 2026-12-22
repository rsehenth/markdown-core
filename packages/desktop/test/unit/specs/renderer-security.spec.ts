import { describe, expect, it, vi } from 'vitest'
import { pathToFileURL } from 'node:url'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { WebContents } from 'electron'
import { safeExternalUrl } from 'main_renderer/ipc/externalUrl'
import { getRendererEntry, handleRendererMessage, onRendererMessage } from 'main_renderer/ipc/trusted'
import {
  allowImageSave,
  claimImageSave,
  resolveImageOutput,
  resolveWorkspacePath,
  setDocumentRootsSource
} from 'main_renderer/ipc/localAccess'

const { handle, on, fromWebContents } = vi.hoisted(() => ({
  handle: vi.fn(),
  on: vi.fn(),
  fromWebContents: vi.fn()
}))
vi.mock('electron', () => ({ ipcMain: { handle, on }, BrowserWindow: { fromWebContents } }))

const mainEvent = () => {
  const url = getRendererEntry()
  const frame = { url: url.href + '?window=1', origin: url.protocol === 'file:' ? 'file://' : url.origin }
  return { sender: { mainFrame: frame }, senderFrame: frame, returnValue: undefined }
}

describe('renderer privileges', () => {
  it('accepts only a top-level frame at the application entry in an application window', () => {
    const listener = vi.fn(() => 'expected')
    fromWebContents.mockReturnValue({})
    handleRendererMessage('test-channel', listener)
    const dispatch = handle.mock.lastCall?.[1]
    if (!dispatch) throw new Error('IPC handler not registered')
    const event = mainEvent()
    expect(dispatch(event)).toBe('expected')
    expect(() => dispatch({ ...event, senderFrame: { ...event.senderFrame } })).toThrow('Untrusted IPC sender')
    event.senderFrame.url = pathToFileURL('fixture.html').href
    expect(() => dispatch(event)).toThrow('Untrusted IPC sender')
    fromWebContents.mockReturnValue(null)
    expect(() => dispatch(mainEvent())).toThrow('Untrusted IPC sender')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('returns boot data synchronously for the trusted frame', () => {
    fromWebContents.mockReturnValue({})
    onRendererMessage('test-boot', event => { event.returnValue = 'ready' })
    const event = mainEvent()
    const dispatch = on.mock.lastCall?.[1]
    if (!dispatch) throw new Error('IPC listener not registered')
    dispatch(event)
    expect(event.returnValue).toBe('ready')
  })

  it('allows browser and basic email links, rejecting local and unknown protocols', () => {
    expect(safeExternalUrl('https://example.test/notes')).toBe('https://example.test/notes')
    expect(safeExternalUrl('mailto:team@example.test')).toBe('mailto:team@example.test')
    expect(safeExternalUrl('file:///fixture.pdf')).toBeNull()
    expect(safeExternalUrl('other:fixture')).toBeNull()
    expect(safeExternalUrl('https://user@example.test/path')).toBeNull()
  })

  it('scopes creation to the open workspace and reserves external image saves for the selecting window', async() => {
    const root = await mkdtemp(path.join(tmpdir(), 'markdown-core-paths-'))
    try {
      const workspace = path.join(root, 'workspace')
      const images = path.join(root, 'images')
      const image = path.join(root, 'chart.png')
      await mkdir(workspace)
      const canonicalRoot = await realpath(root)
      const sender = {} as WebContents
      const other = {} as WebContents
      setDocumentRootsSource(contents => contents === sender ? [workspace] : [], () => images)

      expect(await resolveWorkspacePath(sender, path.join(workspace, 'draft.md'), true))
        .toBe(path.join(canonicalRoot, 'workspace', 'draft.md'))
      expect(await resolveWorkspacePath(other, path.join(workspace, 'draft.md'), true)).toBeNull()
      expect(await resolveWorkspacePath(sender, path.join(root, 'outside.md'), true)).toBeNull()
      expect(await resolveWorkspacePath(sender, workspace, true)).toBeNull()
      expect(await resolveWorkspacePath(sender, images, true)).toBeNull()
      expect(await resolveImageOutput(sender, images)).toBe(path.join(canonicalRoot, 'images'))

      expect(await claimImageSave(sender, image)).toBeNull()
      expect(await allowImageSave(sender, image)).toBe(true)
      expect(await claimImageSave(other, image)).toBeNull()
      expect(await claimImageSave(sender, image)).toBe(path.join(canonicalRoot, 'chart.png'))
      expect(await claimImageSave(sender, image)).toBeNull()
    } finally {
      setDocumentRootsSource(() => [], () => '')
      await rm(root, { recursive: true, force: true })
    }
  })
})
