import { createHash, createPublicKey, verify } from 'node:crypto'
import { createReadStream } from 'node:fs'
import type { UpdateArch, UpdateKind, UpdatePlatform, UpdateTarget } from '../../shared/types/updates'

export const repository = 'rsehenth/markdown-core'
export const manifestLimit = 96 * 1024
export const artifactLimit = 512 * 1024 * 1024
export const stableVersion = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/
export const sha256Pattern = /^[a-f0-9]{64}$/
const dualArch = ['x64', 'arm64'] as const
export const updatePackages: Record<UpdatePlatform, {
  artifactPrefix: string
  manifestName: string
  arches: readonly UpdateArch[]
  kinds: readonly UpdateKind[]
}> = {
  win32: {
    artifactPrefix: 'win', manifestName: 'markdown-core-update.json',
    arches: dualArch, kinds: ['nsis', 'portable', 'zip']
  },
  linux: {
    artifactPrefix: 'linux', manifestName: 'markdown-core-update-linux.json',
    arches: ['x64'], kinds: ['appimage', 'deb']
  },
  darwin: {
    artifactPrefix: 'mac', manifestName: 'markdown-core-update-mac.json',
    arches: dualArch, kinds: ['dmg', 'zip']
  }
}

const suffixes: Record<UpdateKind, string> = {
  nsis: '-setup.exe', portable: '-portable.exe', zip: '.zip', appimage: '.AppImage', deb: '.deb', dmg: '.dmg'
}

export function manifestFiles(platform: UpdatePlatform) {
  const manifest = updatePackages[platform].manifestName
  return { manifest, signature: manifest + '.sig' }
}

export interface Artifact extends UpdateTarget {
  name: string
  size: number
  sha256: string
}

interface ManifestFields {
  product: 'com.markdowncore.app'
  repository: typeof repository
  channel: 'stable'
  version: string
  tag: string
  notes: string
  artifacts: Artifact[]
}

type Manifest = ManifestFields & ({ schema: 1 } | { schema: 2; platform: 'linux' | 'darwin' })

export function compareStable(a: string, b: string): number {
  const left = stableVersion.exec(a)
  const right = stableVersion.exec(b)
  if (!left || !right) throw new Error('Invalid stable version')
  return Number(left[1]) - Number(right[1]) ||
    Number(left[2]) - Number(right[2]) || Number(left[3]) - Number(right[3])
}

export const artifactName = (version: string, { platform, arch, kind }: UpdateTarget): string =>
  'markdown-core-' + updatePackages[platform].artifactPrefix + '-' + arch + '-' + version + suffixes[kind]

export function makeManifest(platform: UpdatePlatform, version: string, notes: string, artifacts: Artifact[]): Manifest {
  const fields: ManifestFields = {
    product: 'com.markdowncore.app', repository, channel: 'stable',
    version, tag: 'v' + version, notes, artifacts
  }
  return platform === 'win32' ? { schema: 1, ...fields } : { schema: 2, platform, ...fields }
}

export function parseManifest(bytes: Buffer, version: string, platform: UpdatePlatform): Manifest {
  if (bytes.length > manifestLimit || !stableVersion.test(version)) throw new Error('Invalid manifest')
  const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  const { arches, kinds } = updatePackages[platform]
  if (!value || typeof value.notes !== 'string' || value.notes.length > 12_000 ||
      !Array.isArray(value.artifacts) || value.artifacts.length < 1 ||
      value.artifacts.length > kinds.length * arches.length) throw new Error('Invalid manifest')

  const names = new Set<string>()
  const artifacts = value.artifacts.map((artifact: Artifact): Artifact => {
    if (!artifact || artifact.platform !== platform || !arches.includes(artifact.arch) ||
        !kinds.includes(artifact.kind) || artifact.name !== artifactName(version, artifact) ||
        names.has(artifact.name) || !Number.isSafeInteger(artifact.size) ||
        artifact.size < 1 || artifact.size > artifactLimit ||
        typeof artifact.sha256 !== 'string' || !sha256Pattern.test(artifact.sha256)) throw new Error('Invalid asset')

    names.add(artifact.name)
    return {
      platform, arch: artifact.arch, kind: artifact.kind, name: artifact.name,
      size: artifact.size, sha256: artifact.sha256
    }
  })
  // A single serialized representation rejects extra or duplicate properties and binds the release tag.
  const manifest = makeManifest(platform, version, value.notes, artifacts)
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

export function verifyManifest(
  bytes: Buffer, signature: Buffer, spki: string, version: string, platform: UpdatePlatform
): Manifest {
  if (bytes.length > manifestLimit || signature.length !== 64 ||
      !verify('sha256', bytes, { key: publisherKey(spki), dsaEncoding: 'ieee-p1363' }, signature))
    throw new Error('Invalid manifest signature')
  return parseManifest(bytes, version, platform)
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
