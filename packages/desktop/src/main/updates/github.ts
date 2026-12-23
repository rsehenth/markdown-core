import {
  compareStable, manifestFiles, manifestLimit, repository, stableVersion, verifyManifest, type Artifact
} from '../../common/updates/manifest'
import type { UpdateError, UpdateTarget } from '@shared/types/updates'

const api = 'https://api.github.com/repos/' + repository + '/releases'
const assets = 'https://github.com/' + repository + '/releases/download/'
const requestTimeout = 15_000
const maximumPages = 5

export class UpdateFailure extends Error {
  constructor(readonly code: UpdateError) {
    super(code)
  }
}

interface Release {
  version: string
  tag: string
  assets: unknown[]
}

export interface Offer {
  version: string
  notes: string
  artifact: Artifact
  url: string
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new UpdateFailure('release')
  return value as Record<string, unknown>
}

async function boundedBody(response: Response, limit: number): Promise<Buffer> {
  const declared = response.headers.get('content-length')
  if (!response.body || (declared !== null && Number(declared) > limit)) {
    await response.body?.cancel()
    throw new UpdateFailure('release')
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) throw new UpdateFailure('release')
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks, size)
}

export class GitHubUpdates {
  constructor(private readonly request: typeof fetch = fetch) {}

  private async _fetch(url: string, signal: AbortSignal, json = false): Promise<Response> {
    try {
      return await this.request(url, {
        signal, redirect: 'manual', credentials: 'omit', cache: 'no-store',
        headers: json
          ? { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Markdown-Core' }
          : { Accept: 'application/octet-stream', 'User-Agent': 'Markdown-Core' }
      })
    } catch {
      throw new UpdateFailure('network')
    }
  }

  private async _requireOk(response: Response): Promise<void> {
    if (response.status === 200) return
    await response.body?.cancel()
    if (response.status === 403 || response.status === 429) throw new UpdateFailure('rate-limit')
    throw new UpdateFailure(response.status >= 500 ? 'network' : 'release')
  }

  async asset(url: string, signal: AbortSignal): Promise<Response> {
    if (!url.startsWith(assets)) throw new UpdateFailure('release')
    let response = await this._fetch(url, signal)
    if (response.status === 302) {
      const redirect = URL.parse(response.headers.get('location') ?? '')
      await response.body?.cancel()
      if (!redirect || redirect.origin !== 'https://release-assets.githubusercontent.com' ||
          redirect.username || redirect.password || redirect.hash ||
          !redirect.pathname.startsWith('/github-production-release-asset/')) throw new UpdateFailure('release')
      response = await this._fetch(redirect.href, signal)
    }
    await this._requireOk(response)
    return response
  }

  private _findAsset(release: Release, name: string, limit: number): { url: string; size: number } {
    const rows = release.assets.map(record).filter((row) => row.name === name)
    const row = rows[0]
    const url = assets + release.tag + '/' + name
    if (rows.length !== 1 || row.state !== 'uploaded' || row.browser_download_url !== url ||
        typeof row.size !== 'number' || !Number.isSafeInteger(row.size) ||
        row.size < 1 || row.size > limit) throw new UpdateFailure('release')
    return { url, size: row.size }
  }

  private async _latest(signal: AbortSignal): Promise<Release | null> {
    let latest: Release | null = null
    const seen = new Set<string>()
    for (let page = 1; page <= maximumPages; page++) {
      const response = await this._fetch(api + '?per_page=30&page=' + page, signal, true)
      await this._requireOk(response)
      const bytes = await boundedBody(response, 1024 * 1024)
      let body: unknown
      try {
        body = JSON.parse(bytes.toString('utf8'))
      } catch {
        throw new UpdateFailure('release')
      }
      if (!Array.isArray(body) || body.length > 30) throw new UpdateFailure('release')

      for (const item of body) {
        const row = record(item)
        if (row.draft !== false || row.prerelease !== false ||
            typeof row.tag_name !== 'string' || !row.tag_name.startsWith('v')) continue
        const version = row.tag_name.slice(1)
        if (!stableVersion.test(version)) continue
        if (seen.has(version) || !Array.isArray(row.assets) ||
            typeof row.published_at !== 'string' || !(Date.parse(row.published_at) > 0))
          throw new UpdateFailure('release')
        seen.add(version)
        if (!latest || compareStable(version, latest.version) > 0)
          latest = { version, tag: row.tag_name, assets: row.assets }
      }

      // Follow the presence of another page, using the fixed repository route.
      if (!response.headers.get('link')?.includes('; rel="next"')) return latest
    }
    throw new UpdateFailure('release')
  }

  async check(
    installed: string, { platform, arch, kind }: UpdateTarget, key: string, cancel: AbortSignal
  ): Promise<'current' | 'no-release' | Offer> {
    const signal = AbortSignal.any([cancel, AbortSignal.timeout(requestTimeout)])
    try {
      const release = await this._latest(signal)
      if (!release) return 'no-release'
      if (compareStable(release.version, installed) <= 0) return 'current'
      const files = manifestFiles(platform)
      if (platform !== 'win32' && !release.assets.some((row) => {
        const { name } = record(row)
        return name === files.manifest || name === files.signature
      })) throw new UpdateFailure('incompatible')
      const manifest = this._findAsset(release, files.manifest, manifestLimit)
      const signature = this._findAsset(release, files.signature, 64)
      const [bytes, proof] = await Promise.all([
        this.asset(manifest.url, signal).then((response) => boundedBody(response, manifest.size)),
        this.asset(signature.url, signal).then((response) => boundedBody(response, signature.size))
      ])

      let signed
      try {
        if (bytes.length !== manifest.size || proof.length !== signature.size)
          throw new Error('Unexpected manifest size')
        signed = verifyManifest(bytes, proof, key, release.version, platform)
      } catch {
        throw new UpdateFailure('signature')
      }

      const matchingArch = signed.artifacts.filter((item) => item.platform === platform && item.arch === arch)
      // Both macOS formats install the same bundle. Prefer DMG when both are signed for this architecture.
      const artifact = matchingArch.find((item) => item.kind === kind) ??
        (platform === 'darwin' && kind === 'dmg' ? matchingArch.find((item) => item.kind === 'zip') : undefined)
      if (!artifact) throw new UpdateFailure('incompatible')
      const { url, size } = this._findAsset(release, artifact.name, artifact.size)
      if (size !== artifact.size) throw new UpdateFailure('integrity')
      return { version: signed.version, notes: signed.notes, artifact, url }
    } catch (error) {
      if (error instanceof UpdateFailure) throw error
      throw new UpdateFailure('network')
    }
  }
}
