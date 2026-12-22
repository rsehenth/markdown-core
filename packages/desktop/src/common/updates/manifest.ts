import { createHash, createPublicKey, verify } from 'node:crypto'
import { createReadStream } from 'node:fs'
import type { UpdateKind } from '../../shared/types/updates'

export const repository = 'rsehenth/markdown-core'
export const manifestName = 'markdown-core-update.json'
export const signatureName = manifestName + '.sig'
export const manifestLimit = 96 * 1024
export const artifactLimit = 512 * 1024 * 1024
export const stableVersion = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/
export const sha256Pattern = /^[a-f0-9]{64}$/
export const kinds = ['nsis', 'portable', 'zip'] as const
export const architectures = ['x64', 'arm64'] as const
export type UpdateArch = typeof architectures[number]
export interface Artifact {
  platform: 'win32'
  arch: UpdateArch
  kind: UpdateKind
  name: string
  size: number
  sha256: string
}

interface Manifest {
  schema: 1
  product: 'com.markdowncore.app'
  repository: typeof repository
  channel: 'stable'
  version: string
  tag: string
  notes: string
  artifacts: Artifact[]
}

export function compareStable(a: string, b: string): number {
  const left = stableVersion.exec(a)
  const right = stableVersion.exec(b)
  if (!left || !right) throw new Error('Invalid stable version')
  return Number(left[1]) - Number(right[1]) ||
    Number(left[2]) - Number(right[2]) || Number(left[3]) - Number(right[3])
}

export const artifactName = (version: string, arch: UpdateArch, kind: UpdateKind): string =>
  'markdown-core-win-' + arch + '-' + version +
  (kind === 'nsis' ? '-setup.exe' : kind === 'portable' ? '-portable.exe' : '.zip')

export function makeManifest(version: string, notes: string, artifacts: Artifact[]): Manifest {
  return {
    schema: 1, product: 'com.markdowncore.app', repository, channel: 'stable',
    version, tag: 'v' + version, notes, artifacts
  }
}

export function parseManifest(bytes: Buffer, version: string): Manifest {
  if (bytes.length > manifestLimit || !stableVersion.test(version)) throw new Error('Invalid manifest')
  const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  if (typeof value.notes !== 'string' || value.notes.length > 12_000 ||
      !Array.isArray(value.artifacts) || value.artifacts.length < 1 ||
      value.artifacts.length > kinds.length * architectures.length) throw new Error('Invalid manifest')

  const names = new Set<string>()
  const artifacts = value.artifacts.map((artifact: Artifact): Artifact => {
    if (artifact.platform !== 'win32' || !architectures.includes(artifact.arch) ||
        !kinds.includes(artifact.kind) || artifact.name !== artifactName(version, artifact.arch, artifact.kind) ||
        names.has(artifact.name) || !Number.isSafeInteger(artifact.size) ||
        artifact.size < 1 || artifact.size > artifactLimit ||
        typeof artifact.sha256 !== 'string' || !sha256Pattern.test(artifact.sha256)) throw new Error('Invalid asset')

    names.add(artifact.name)
    return {
      platform: 'win32', arch: artifact.arch, kind: artifact.kind, name: artifact.name,
      size: artifact.size, sha256: artifact.sha256
    }
  })
  // A single serialized representation rejects extra or duplicate properties and binds the release tag.
  const manifest = makeManifest(version, value.notes, artifacts)
  if (!Buffer.from(JSON.stringify(manifest)).equals(bytes)) throw new Error('Invalid manifest')
  return manifest
}

export function publisherKey(spki: string) {
  const der = Buffer.from(spki, 'base64')
  if (der.length !== 91 || der.toString('base64') !== spki) throw new Error('Invalid publisher key')
  const key = createPublicKey({ key: der, type: 'spki', format: 'der' })
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1' ||
      !key.export({ type: 'spki', format: 'der' }).equals(der)) throw new Error('Invalid publisher key')
  return key
}

export function verifyManifest(bytes: Buffer, signature: Buffer, spki: string, version: string): Manifest {
  if (bytes.length > manifestLimit || signature.length !== 64 ||
      !verify('sha256', bytes, { key: publisherKey(spki), dsaEncoding: 'ieee-p1363' }, signature))
    throw new Error('Invalid manifest signature')
  return parseManifest(bytes, version)
}

export async function hashArtifact(file: string, limit = artifactLimit) {
  const hash = createHash('sha256')
  let size = 0
  for await (const chunk of createReadStream(file)) {
    size += chunk.length
    if (size > limit) throw new Error('Artifact exceeds size limit')
    hash.update(chunk)
  }
  if (!size) throw new Error('Empty artifact')
  return { size, sha256: hash.digest('hex') }
}

export async function verifyArtifact(file: string, artifact: Artifact): Promise<void> {
  const actual = await hashArtifact(file, artifact.size)
  if (actual.size !== artifact.size || actual.sha256 !== artifact.sha256) throw new Error('Artifact mismatch')
}
