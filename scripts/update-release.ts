import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises'
import path from 'node:path'
import {
  artifactName, hashArtifact, makeManifest, manifestFiles, parseManifest, publisherKey, sha256Pattern,
  stableVersion, updatePackages, verifyArtifact, verifyManifest, type Artifact
} from '../packages/desktop/src/common/updates/manifest'
import type { UpdatePlatform } from '../packages/desktop/src/shared/types/updates'

async function prepare(platform: UpdatePlatform, version: string, dir: string, notesFile: string): Promise<void> {
  if (!notesFile) throw new Error('Provide release notes as a plain UTF-8 text file')
  const files = new Set(await readdir(dir))
  const notes = await readFile(notesFile, 'utf8')
  const artifacts: Artifact[] = []
  const { arches, kinds } = updatePackages[platform]
  for (const arch of arches) {
    for (const kind of kinds) {
      const target = { platform, arch, kind }
      const name = artifactName(version, target)
      if (!files.has(name)) continue
      artifacts.push({ ...target, name, ...await hashArtifact(path.join(dir, name)) })
    }
  }
  const bytes = Buffer.from(JSON.stringify(makeManifest(platform, version, notes, artifacts)))
  parseManifest(bytes, version, platform)
  await writeFile(path.join(dir, manifestFiles(platform).manifest), bytes, { flag: 'wx' })
}

async function readApprovedKey(file: string, approved: string): Promise<string> {
  if (!file || !sha256Pattern.test(approved)) throw new Error('Provide a public SPKI and approved SHA-256')
  const encoded = (await readFile(file, 'utf8')).trim()
  const key = publisherKey(encoded)
  const fingerprint = createHash('sha256').update(key.export({ type: 'spki', format: 'der' })).digest('hex')
  if (fingerprint !== approved) throw new Error('Public SPKI differs from the approved fingerprint')
  return encoded
}

async function main() {
  const args = process.argv.slice(2)
  let platform: UpdatePlatform = 'win32'
  if (args.at(-2) === '--platform') {
    const selected = args.pop()
    args.pop()
    if (selected !== 'win32' && selected !== 'linux' && selected !== 'darwin')
      throw new Error('Use --platform win32, linux, or darwin')
    platform = selected
  }
  if (args.includes('--platform')) throw new Error('Place --platform and its value at the end of the command')
  const [action, version, dir, keyFile, approvedKeySha256, signer, ...extra] = args
  if (!dir || !stableVersion.test(version ?? '')) throw new Error('Provide a stable version and an artifact directory')
  if (action === 'prepare') {
    if (approvedKeySha256) throw new Error('Preparation accepts only the version, artifact directory and notes file')
    return prepare(platform, version, dir, keyFile)
  }

  if (action !== 'sign' && action !== 'verify' && action !== 'verify-metadata')
    throw new Error('Use prepare, sign, verify, or verify-metadata')
  if (extra.length || (action !== 'sign' && signer))
    throw new Error('Verification accepts only the version, artifact directory, public SPKI and approved SPKI SHA-256')

  const encoded = await readApprovedKey(keyFile, approvedKeySha256)
  const names = manifestFiles(platform)
  const file = path.resolve(dir, names.manifest)
  const proof = path.resolve(dir, names.signature)
  const bytes = await readFile(file)
  if (action === 'sign') {
    if (!signer || !path.isAbsolute(signer))
      throw new Error('Provide the absolute path to the independently approved external signer')
    for (const artifact of parseManifest(bytes, version, platform).artifacts)
      await verifyArtifact(path.join(dir, artifact.name), artifact)
    await writeFile(proof, '', { flag: 'wx' })
    try {
      execFileSync(signer, [file, proof], { stdio: 'inherit', windowsHide: true })
      await verifyRelease()
    } catch (error) {
      await unlink(proof)
      throw error
    }
  } else {
    await verifyRelease()
  }
  console.log('Verified manifest signature and artifact digests')

  async function verifyRelease(): Promise<void> {
    const manifest = verifyManifest(bytes, await readFile(proof), encoded, version, platform)
    for (const artifact of manifest.artifacts) await verifyArtifact(path.join(dir, artifact.name), artifact)
    if (!(await readFile(file)).equals(bytes)) throw new Error('Manifest changed during verification')
  }
}

void main().catch((error: unknown) => {
  // Child-process errors can embed external signer output or paths. Keep custody details out of logs.
  const isChildError = error instanceof Error && ('status' in error || 'code' in error)
  if (isChildError) console.error('Release operation failed while accessing an input, output or signer.')
  else console.error(error instanceof Error ? error.message : 'Release operation failed.')
  process.exitCode = 1
})
