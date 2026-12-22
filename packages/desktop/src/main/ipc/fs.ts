import { handleRendererMessage } from './trusted'
import fs from 'fs-extra'
import { type Stats } from 'fs'
import path from 'node:path'
import { type WebContents } from 'electron'
import {
  isFile as commonIsFile,
  isDirectory as commonIsDirectory,
  isExecutableFile
} from 'common/filesystem'
import { containsPath } from 'common/filesystem/paths'
import type { SerializedStat } from '@shared/types/files'
import type { SidebarMoveRequest, SidebarMoveResult } from '@shared/types/project'
import { copyFileWithContentHash } from '../filesystem'
import {
  allowSelectedImage,
  canonicalLocalPath,
  claimImageSave,
  isImagePath,
  isLocalAbsolutePath,
  resolveDocumentResource,
  resolveImageOutput,
  resolveWorkspacePath
} from './localAccess'

const serializeStat = (stats: Stats): SerializedStat => ({
  size: stats.size,
  birthtimeMs: stats.birthtimeMs,
  mtimeMs: stats.mtimeMs,
  ctimeMs: stats.ctimeMs,
  isFile: stats.isFile(),
  isDirectory: stats.isDirectory(),
  isSymbolicLink: stats.isSymbolicLink()
})

const requirePath = (input: unknown): string => {
  if (!isLocalAbsolutePath(input)) throw new Error('Invalid local path')
  return input
}

const toBuffer = (data: unknown): string | Buffer => {
  if (Buffer.isBuffer(data)) return data
  if (data instanceof Uint8Array) return Buffer.from(data)
  if (typeof data === 'string') return data
  if (
    typeof data === 'object' &&
    data !== null &&
    (data as { type?: string }).type === 'Buffer' &&
    Array.isArray((data as { data?: unknown }).data)
  ) {
    const bytes = (data as { data: number[] }).data
    if (bytes.every(byte => Number.isInteger(byte) && byte >= 0 && byte <= 255)) return Buffer.from(bytes)
  }
  throw new Error('Invalid file data')
}

const requireWorkspaceMutation = async(sender: WebContents, pathname: string): Promise<string> => {
  const target = await resolveWorkspacePath(sender, pathname, true)
  if (!target) throw new Error('Path is outside the writable document workspace')
  return target
}

const requireImageOutput = async(sender: WebContents, pathname: string): Promise<string> => {
  const target = await resolveImageOutput(sender, pathname)
  if (!target) throw new Error('Path is outside the configured image folders')
  return target
}

export interface FileOperations {
  exportThemeDirectory: string
  move(sender: WebContents, src: string, dest: string, write: () => Promise<void>): Promise<void>
  moveInProject(sender: WebContents, request: SidebarMoveRequest): Promise<SidebarMoveResult>
}
export const registerFsHandlers = (operations?: FileOperations): void => {
  handleRendererMessage('mt::project-move-item', (event, request: SidebarMoveRequest) => {
    if (!operations) throw new Error('Project operations unavailable')
    if (!request || typeof request.rootKey !== 'string' ||
        !isLocalAbsolutePath(request.source) || !isLocalAbsolutePath(request.targetDirectory))
      throw new Error('Invalid project move request')
    return operations.moveInProject(event.sender, request)
  })
  handleRendererMessage('mt::fs::is-file', (_e, p: string) => isLocalAbsolutePath(p) && commonIsFile(p))
  handleRendererMessage('mt::fs::is-directory', (_e, p: string) => isLocalAbsolutePath(p) && commonIsDirectory(p))
  handleRendererMessage('mt::fs::copy', async({ sender }, src: string, dest: string) => {
    await requireWorkspaceMutation(sender, src)
    const target = await requireWorkspaceMutation(sender, dest)
    await fs.copy(src, target, { overwrite: false, errorOnExist: true })
  })
  handleRendererMessage('mt::fs::copy-with-content-hash', async({ sender }, src: string, outputDir: string) => {
    const source = await resolveDocumentResource(sender, src)
    if (!source || !isImagePath(src) || !isImagePath(source) || !(await fs.stat(source)).isFile())
      throw new Error('Image source is outside the authorized paths')
    return copyFileWithContentHash(source, await requireImageOutput(sender, outputDir))
  })
  handleRendererMessage('mt::fs::ensure-dir', async({ sender }, p: string) =>
    fs.ensureDir(await requireImageOutput(sender, p)))

  handleRendererMessage('mt::fs::output-file', async({ sender }, p: string, data: unknown) => {
    if (data !== '') throw new Error('Only an empty file can be created here')
    await fs.outputFile(await requireWorkspaceMutation(sender, p), '', { flag: 'wx' })
  })
  handleRendererMessage('mt::fs::move', async({ sender }, src: string, dest: string) => {
    const move = async() => {
      await requireWorkspaceMutation(sender, src)
      const target = await requireWorkspaceMutation(sender, dest)
      await fs.move(src, target, { overwrite: false })
    }
    await requireWorkspaceMutation(sender, src)
    await requireWorkspaceMutation(sender, dest)
    if (operations) return operations.move(sender, src, dest, move)
    return move()
  })
  handleRendererMessage('mt::fs::stat', async(_e, p: string) => serializeStat(await fs.stat(requirePath(p))))

  handleRendererMessage('mt::fs::write-file', async({ sender }, p: string, data: unknown) => {
    const image = toBuffer(data)
    if (typeof image === 'string' || !image.length || image.length > 64 * 1024 * 1024)
      throw new Error('Invalid image bytes')
    const selected = await claimImageSave(sender, p)
    if (!selected && (!isLocalAbsolutePath(p) || !/^[a-f0-9]{40}\./i.test(path.basename(p)) || !isImagePath(p)))
      throw new Error('An image save location has not been authorized')
    const target = selected ?? await requireImageOutput(sender, p)
    if (!isImagePath(target)) throw new Error('Invalid image destination')
    await fs.writeFile(target, image)
    if (selected) await allowSelectedImage(sender, target)
  })
  handleRendererMessage('mt::fs::read-file', async(_e, p: string, encoding?: BufferEncoding) => {
    if (encoding !== undefined && (typeof encoding !== 'string' || !Buffer.isEncoding(encoding)))
      throw new Error('Invalid file encoding')
    const [root, target] = await Promise.all([
      canonicalLocalPath(operations?.exportThemeDirectory),
      canonicalLocalPath(p)
    ])
    if (!root || !target || !containsPath(root, target) ||
        path.extname(target).toLowerCase() !== '.css')
      throw new Error('Invalid export theme file')
    return fs.readFile(target, encoding)
  })
  handleRendererMessage('mt::fs::path-exists', (_e, p: string) => isLocalAbsolutePath(p) && fs.pathExists(p))
  handleRendererMessage('mt::fs::unlink', async(event, p: string) => {
    await requireWorkspaceMutation(event.sender, p)
    await fs.unlink(p)
  })
  handleRendererMessage('mt::fs::readdir', async(_e, p: string) => {
    const root = await canonicalLocalPath(operations?.exportThemeDirectory)
    const target = await canonicalLocalPath(p)
    if (!root || root !== target) throw new Error('Invalid export theme directory')
    return fs.readdir(root)
  })
  // The same predicate the main process spawns by, or the preferences panel
  // green-ticks a cliScript that then fails with EACCES.
  handleRendererMessage('mt::fs::is-executable', (_e, p: string) => isExecutableFile(p))
}
