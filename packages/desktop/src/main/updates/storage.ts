import { createWriteStream } from 'node:fs'
import { lstat, mkdir, mkdtemp, readFile, readdir, rmdir, unlink } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { stableVersion, verifyArtifact } from '../../common/updates/manifest'
import { UpdateFailure, type GitHubUpdates, type Offer } from './github'

const transferTimeout = 10 * 60_000
const expiry = 7 * 24 * 60 * 60_000
const stagedName = /^markdown-core-(?:win-(?:x64|arm64)-[\d.]+(?:-setup\.exe|-portable\.exe|\.zip)|linux-x64-[\d.]+\.(?:AppImage|deb)|mac-(?:x64|arm64)-[\d.]+\.(?:dmg|zip))$/

export async function removeDownload(file: string): Promise<void> {
  await unlink(file).catch(() => {})
  await rmdir(path.dirname(file)).catch(() => {})
}

export async function pruneDownloads(root: string): Promise<void> {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^pending-[a-zA-Z0-9]{6}$/.test(entry.name)) continue
    const dir = path.join(root, entry.name)
    const info = await lstat(dir).catch(() => null)
    if (!info?.isDirectory() || Date.now() - info.mtimeMs < expiry) continue
    for (const file of await readdir(dir, { withFileTypes: true })) {
      if (file.isFile() && stagedName.test(file.name))
        await removeDownload(path.join(dir, file.name))
    }
    await rmdir(dir).catch(() => {})
  }
}

export async function readLastChecked(file: string): Promise<number | null> {
  try {
    const info = await lstat(file)
    if (!info.isFile() || info.size > 16) return null
    const value = Number(await readFile(file, 'utf8'))
    return Number.isSafeInteger(value) && value > 0 && value <= Date.now() ? value : null
  } catch {
    return null
  }
}

export async function readDismissed(file: string): Promise<string | null> {
  try {
    const info = await lstat(file)
    if (!info.isFile() || info.size > 32) return null
    const value = await readFile(file, 'utf8')
    return stableVersion.test(value) ? value : null
  } catch {
    return null
  }
}

export async function downloadArtifact(
  client: GitHubUpdates, root: string, offer: Offer, cancel: AbortSignal,
  progress: (percent: number) => void, verifying: () => void
): Promise<string> {
  const { artifact } = offer
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(transferTimeout)])
  await mkdir(root, { recursive: true, mode: 0o700 })
  if (!(await lstat(root)).isDirectory()) throw new UpdateFailure('storage')
  const file = path.join(await mkdtemp(path.join(root, 'pending-')), artifact.name)
  let networkFinished = false
  try {
    const response = await client.asset(offer.url, signal)
    if (!response.body) throw new UpdateFailure('network')
    const body = response.body
    async function* bounded() {
      let bytes = 0
      let last = 0
      const reader = body.getReader()
      try {
        while (true) {
          const { done, value } = await reader.read().catch(() => { throw new UpdateFailure('network') })
          if (done) break
          bytes += value.length
          if (bytes > artifact.size) throw new UpdateFailure('integrity')
          if (Date.now() - last >= 150) {
            progress(Math.floor(bytes / artifact.size * 100))
            last = Date.now()
          }
          yield value
        }
        if (bytes !== artifact.size) throw new UpdateFailure('integrity')
      } finally {
        await reader.cancel().catch(() => {})
        reader.releaseLock()
      }
    }

    await pipeline(Readable.from(bounded()), createWriteStream(file, { flags: 'wx', mode: 0o600 }), { signal })
    networkFinished = true
    progress(100)
    verifying()
    await verifyArtifact(file, artifact)
    return file
  } catch (error) {
    await removeDownload(file)
    if (error instanceof UpdateFailure) throw error
    if (signal.aborted) throw new UpdateFailure('network')
    throw new UpdateFailure(networkFinished ? 'integrity' : 'storage')
  }
}
