import { lstat, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { containsPath, IMAGE_EXTENSIONS } from 'common/filesystem/paths'
import type { WebContents } from 'electron'

let rootsForSender: (sender: WebContents) => readonly string[] = () => []
let imageDirectory: () => string = () => ''
const selectedImages = new WeakMap<WebContents, Set<string>>()
const imageSaveTargets = new WeakMap<WebContents, Set<string>>()

export const setDocumentRootsSource = (
  source: typeof rootsForSender,
  getImageDirectory?: typeof imageDirectory
): void => {
  rootsForSender = source
  if (getImageDirectory) imageDirectory = getImageDirectory
}

export const isLocalAbsolutePath = (value: unknown): value is string => {
  if (typeof value !== 'string' || !path.isAbsolute(value) || /\p{Cc}/u.test(value))
    return false
  if (/^[\\/]{2}/.test(value)) return false
  if (process.platform !== 'win32') return true
  if (!/^[a-z]:[\\/]/i.test(value) || value.slice(2).includes(':')) return false
  return !value.slice(3).split(/[\\/]/).some(part =>
    (part !== '.' && part !== '..' && /[ .]$/.test(part)) ||
    /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part)
  )
}

export const canonicalLocalPath = async(value: unknown): Promise<string | null> => {
  if (!isLocalAbsolutePath(value)) return null
  const resolved = await realpath(value).catch(() => null)
  return isLocalAbsolutePath(resolved) ? resolved : null
}

export const allowSelectedImage = async(sender: WebContents, pathname: string): Promise<void> => {
  const resolved = await canonicalLocalPath(pathname)
  if (!resolved || !isImagePath(resolved)) return
  const known = selectedImages.get(sender) ?? new Set<string>()
  known.add(resolved)
  selectedImages.set(sender, known)
}

// Resolve existing ancestors before creating an output. A symlink or junction
// may redirect a path whose final components do not exist yet.
const resolveOutput = async(input: unknown): Promise<string | null> => {
  if (!isLocalAbsolutePath(input)) return null
  let ancestor = path.resolve(input)
  const missing: string[] = []
  for (;;) {
    const canonical = await canonicalLocalPath(ancestor)
    if (canonical) return path.join(canonical, ...missing.reverse())
    try {
      await lstat(ancestor)
      // An existing entry without a real path may be a dangling symlink.
      return null
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return null
    }
    const parent = path.dirname(ancestor)
    if (parent === ancestor) return null
    missing.push(path.basename(ancestor))
    ancestor = parent
  }
}

export const resolveWorkspacePath = async(
  sender: WebContents,
  pathname: string,
  mutation = false
): Promise<string | null> => {
  const target = mutation ? await resolveOutput(pathname) : await canonicalLocalPath(pathname)
  if (!target) return null
  return withinWorkspace(sender, target, mutation)
}

const withinWorkspace = async(sender: WebContents, target: string, mutation = false): Promise<string | null> => {
  for (const candidate of rootsForSender(sender)) {
    const root = await canonicalLocalPath(candidate)
    if (root && containsPath(root, target) && (!mutation || path.relative(root, target))) return target
  }
  return null
}

export const resolveImageOutput = async(sender: WebContents, pathname: string): Promise<string | null> => {
  const target = await resolveOutput(pathname)
  if (!target) return null
  const root = await resolveOutput(imageDirectory())
  return root && containsPath(root, target) ? target : resolveWorkspacePath(sender, pathname, true)
}

export const allowImageSave = async(sender: WebContents, pathname: string): Promise<boolean> => {
  if (!isImagePath(pathname)) return false
  const target = await resolveOutput(pathname)
  if (!target || !isImagePath(target)) return false
  const allowed = imageSaveTargets.get(sender) ?? new Set<string>()
  allowed.add(target)
  imageSaveTargets.set(sender, allowed)
  return true
}

export const claimImageSave = async(sender: WebContents, pathname: string): Promise<string | null> => {
  const target = await resolveOutput(pathname)
  return target && imageSaveTargets.get(sender)?.delete(target) ? target : null
}

export const resolveDocumentResource = async(
  sender: WebContents,
  pathname: string
): Promise<string | null> => {
  const resolved = await canonicalLocalPath(pathname)
  if (!resolved) return null
  if (isImagePath(resolved)) {
    if (selectedImages.get(sender)?.has(resolved)) return resolved
    const root = await canonicalLocalPath(imageDirectory())
    if (root && containsPath(root, resolved)) return resolved
  }
  return withinWorkspace(sender, resolved)
}

export const isImagePath = (pathname: string): boolean =>
  IMAGE_EXTENSIONS.includes(path.extname(pathname).slice(1).toLowerCase())

export const resolveLocalImage = async(sender: WebContents, url: URL): Promise<string | null> => {
  if (url.protocol !== 'file:' || url.host) return null
  try {
    const pathname = fileURLToPath(url)
    if (!isImagePath(pathname)) return null
    const resolved = await resolveDocumentResource(sender, pathname)
    return resolved && isImagePath(resolved) && (await stat(resolved)).isFile() ? resolved : null
  } catch {
    return null
  }
}
