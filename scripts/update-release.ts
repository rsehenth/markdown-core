import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises'
import path from 'node:path'
import {
  architectures, artifactName, hashArtifact, kinds, makeManifest, manifestName, parseManifest,
  publisherKey, sha256Pattern, signatureName, stableVersion, verifyArtifact, verifyManifest, type Artifact
} from '../packages/desktop/src/common/updates/manifest'
import { verifyWindowsSigner } from '../packages/desktop/src/main/updates/windows'
import { UpdateFailure } from '../packages/desktop/src/main/updates/github'

async function prepare(version: string, dir: string, notesFile: string): Promise<void> {
  if (!notesFile) throw new Error('Provide release notes as a plain UTF-8 text file')
  const files = new Set(await readdir(dir))
  const notes = await readFile(notesFile, 'utf8')
  const artifacts: Artifact[] = []
  for (const arch of architectures) {
    for (const kind of kinds) {
      const name = artifactName(version, arch, kind)
      if (!files.has(name)) continue
      artifacts.push({ platform: 'win32', arch, kind, name, ...await hashArtifact(path.join(dir, name)) })
    }
  }
  const bytes = Buffer.from(JSON.stringify(makeManifest(version, notes, artifacts)))
  parseManifest(bytes, version)
  await writeFile(path.join(dir, manifestName), bytes, { flag: 'wx' })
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
  const [action, version, dir, keyFile, approvedKeySha256, signerOrCert] = process.argv.slice(2)
  if (!dir || !stableVersion.test(version ?? '')) throw new Error('Provide a stable version and an artifact directory')
  if (action === 'prepare') return prepare(version, dir, keyFile)

  if (action !== 'sign' && action !== 'verify' && action !== 'verify-metadata')
    throw new Error('Use prepare, sign, verify, or verify-metadata')

  const encoded = await readApprovedKey(keyFile, approvedKeySha256)
  const file = path.resolve(dir, manifestName)
  const proof = path.resolve(dir, signatureName)
  const bytes = await readFile(file)
  const manifest = parseManifest(bytes, version)
  for (const artifact of manifest.artifacts) await verifyArtifact(path.join(dir, artifact.name), artifact)
  if (action === 'sign') {
    if (!signerOrCert || !path.isAbsolute(signerOrCert))
      throw new Error('Provide the absolute path to the independently approved external signer')
    await writeFile(proof, '', { flag: 'wx' })
    try {
      execFileSync(signerOrCert, [file, proof], { stdio: 'inherit', windowsHide: true })
      const signedBytes = await readFile(file)
      if (!signedBytes.equals(bytes)) throw new Error('Manifest changed during signing')
      verifyManifest(signedBytes, await readFile(proof), encoded, version)
    } catch (error) {
      await unlink(proof)
      throw error
    }
  }
  verifyManifest(await readFile(file), await readFile(proof), encoded, version)
  if (!(await readFile(file)).equals(bytes)) throw new Error('Manifest changed during verification')

  if (action === 'verify') {
    if (process.platform !== 'win32' || !sha256Pattern.test(signerOrCert))
      throw new Error('Release verification requires Windows and the approved signer certificate SHA-256')
    for (const artifact of manifest.artifacts.filter((item) => item.kind !== 'zip'))
      await verifyWindowsSigner(path.join(dir, artifact.name), signerOrCert)
  }
  console.log(action === 'verify'
    ? 'Verified metadata, artifact digests and Windows executable signatures'
    : 'Verified metadata signature and artifact digests')
}

void main().catch((error: unknown) => {
  // Child-process errors can embed external signer output or paths. Keep custody details out of logs.
  const isChildError = error instanceof Error && ('status' in error || 'code' in error)
  if (error instanceof UpdateFailure) console.error('Windows Authenticode verification failed.')
  else if (isChildError) console.error('Release operation failed while accessing an input, output or signer.')
  else console.error(error instanceof Error ? error.message : 'Release operation failed.')
  process.exitCode = 1
})
