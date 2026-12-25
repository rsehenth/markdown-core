// @vitest-environment node
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  artifactName, makeManifest, manifestFiles, repository, verifyArtifact, type Artifact
} from '../../../src/common/updates/manifest'
import { GitHubUpdates } from '../../../src/main/updates/github'
import { registerUpdates } from '../../../src/main/updates'
import type Accessor from '../../../src/main/app/accessor'
import * as updateConfig from '../../../src/main/updates/config'
import { downloadArtifact } from '../../../src/main/updates/storage'
import { launchNsisUpdate } from '../../../src/main/updates/windows'
import type { UpdateSnapshot, UpdateTarget } from '../../../src/shared/types/updates'

vi.mock('node:child_process', () => ({ spawn: vi.fn() }))

const ports = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown) => unknown>(),
  showItemInFolder: vi.fn(),
  showErrorBox: vi.fn()
}))
vi.mock('electron', () => ({
  app: { getVersion: () => '1.0.0', isReady: () => false, whenReady: async() => {}, on: vi.fn() },
  BrowserWindow: { fromWebContents: () => ({}) },
  dialog: { showMessageBox: async() => ({ response: 1 }), showErrorBox: ports.showErrorBox },
  shell: { showItemInFolder: ports.showItemInFolder }
}))
vi.mock('../../../src/main/ipc/trusted', () => ({
  handleRendererMessage: (channel: string, handler: (event: unknown) => unknown) => {
    ports.handlers.set(channel, handler)
  },
  onRendererMessage: vi.fn()
}))
vi.mock('../../../src/main/utils/internalIpc', () => ({ emitInternalChannel: vi.fn(), onInternalChannel: vi.fn() }))
vi.mock('../../../src/main/i18n', () => ({ t: (key: string) => key }))
vi.mock('../../../src/main/updates/config', async(importOriginal) => {
  const config = await importOriginal<typeof updateConfig>()
  return { ...config, updateTarget: vi.fn(config.updateTarget) }
})

const version = '1.1.0'
const artifactBytes = Buffer.from('harmless synthetic executable bytes')
const tag = 'v' + version
const rootUrl = 'https://github.com/' + repository + '/releases/download/'
const windows: UpdateTarget = { platform: 'win32', arch: 'x64', kind: 'nsis' }
const appImage: UpdateTarget = { platform: 'linux', arch: 'x64', kind: 'appimage' }
const deb: UpdateTarget = { platform: 'linux', arch: 'x64', kind: 'deb' }
const mac: UpdateTarget = { platform: 'darwin', arch: 'arm64', kind: 'dmg' }
const makeArtifact = (target: UpdateTarget): Artifact => ({
  ...target, name: artifactName(version, target), size: artifactBytes.length,
  sha256: createHash('sha256').update(artifactBytes).digest('hex')
})
const artifact = makeArtifact(windows)

const key = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const spki = key.publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
const productionSpki = updateConfig.trust.manifestSpki
const serialize = (platform = windows.platform, assets = [artifact]) =>
  Buffer.from(JSON.stringify(makeManifest(platform, version, 'Synthetic release', assets)))
const signature = (bytes: Buffer) => sign('sha256', bytes, { key: key.privateKey, dsaEncoding: 'ieee-p1363' })
const response = (bytes: Buffer) => new Response(Uint8Array.from(bytes))
const assetRow = (name: string, size: number, url = rootUrl + tag + '/' + name) =>
  ({ name, size, state: 'uploaded', browser_download_url: url })
const release = (tag_name: string, assets: unknown[] = []) =>
  ({ tag_name, draft: false, prerelease: false, published_at: '2026-12-21T00:00:00Z', assets })

function fixture(options: {
  bytes?: Buffer; proof?: Buffer; target?: UpdateTarget; assets?: Artifact[]; assetUrl?: string;
  assetSize?: number; redirect?: string; releases?: unknown[]
} = {}) {
  const { target = windows, assets = [makeArtifact(target)] } = options
  const names = manifestFiles(target.platform)
  const bytes = options.bytes ?? serialize(target.platform, assets)
  const proof = options.proof ?? signature(bytes)
  const metadata = [
    assetRow(names.manifest, bytes.length), assetRow(names.signature, proof.length),
    ...assets.map((asset) => assetRow(asset.name, options.assetSize ?? asset.size, options.assetUrl))
  ]
  const request = vi.fn<typeof fetch>(async(url) => {
    const address = String(url)
    if (address.startsWith('https://api.github.com/')) return Response.json([
      release('v1.0.1'), { ...release('v5.0.0'), draft: true },
      { ...release('v8.0.0'), prerelease: true }, release('v9.0.0-rc.1'),
      ...(options.releases ?? [release(tag, metadata)]), release('v1.0.0')
    ])
    if (address.endsWith('/' + names.manifest))
      return options.redirect ? new Response(null, { status: 302, headers: { location: options.redirect } }) : response(bytes)
    if (address.endsWith('/' + names.signature)) return response(proof)
    if (assets.some((asset) => address === rootUrl + tag + '/' + asset.name)) return response(artifactBytes)
    throw new Error('Unexpected request')
  })
  const client = new GitHubUpdates(request)
  const check = (installed = '1.0.0', runtime = target) =>
    client.check(installed, runtime, spki, new AbortController().signal)
  return { request, client, check }
}

const dirs: string[] = []
async function temp() {
  const dir = await mkdtemp(path.join(tmpdir(), 'markdown-core-update-test-'))
  dirs.push(dir)
  return dir
}
afterEach(async() => {
  vi.unstubAllGlobals()
  vi.mocked(updateConfig.updateTarget).mockReset()
  updateConfig.trust.manifestSpki = productionSpki
  ports.handlers.clear()
  vi.clearAllMocks()
  for (const dir of dirs.splice(0)) {
    if (path.dirname(dir) !== path.resolve(tmpdir()) || !path.basename(dir).startsWith('markdown-core-update-test-'))
      throw new Error('Invalid fixture directory')
    await rm(dir, { recursive: true, force: true })
  }
})

describe('running distribution', () => {
  it('uses the Windows launcher and Linux package markers, and rejects unknown Linux distributions', async() => {
    const resourcesPath = await temp()
    const host = { resourcesPath, arch: 'x64' as const, env: {}, platform: 'win32' as const }
    expect(updateConfig.updateTarget(host, false)).toBeNull()
    expect(updateConfig.updateTarget(host, true)).toEqual({ ...windows, kind: 'zip' })
    await writeFile(path.join(resourcesPath, 'markdown-core-nsis'), 'test')
    expect(updateConfig.updateTarget(host, true)).toEqual(windows)
    const imagePath = path.join(resourcesPath, 'package')
    expect(updateConfig.updateTarget({ ...host, env: { PORTABLE_EXECUTABLE_DIR: resourcesPath } }, true))
      .toEqual({ ...windows, kind: 'portable' })

    const linux = { ...host, platform: 'linux' as const }
    expect(updateConfig.updateTarget(linux, true)).toBeNull()
    const env = { APPIMAGE: imagePath, APPDIR: path.join(resourcesPath, 'appdir') }
    expect(updateConfig.updateTarget({ ...linux, env }, true)).toBeNull()
    await writeFile(path.join(resourcesPath, 'markdown-core-deb'), 'test')
    expect(updateConfig.updateTarget({ ...linux, env }, true)).toEqual(deb)
    const image = { ...linux, resourcesPath: path.join(env.APPDIR, 'resources'), env }
    expect(updateConfig.updateTarget(image, true)).toEqual(appImage)
    expect(updateConfig.updateTarget({ ...image, arch: 'arm64' }, true)).toBeNull()
  })

  it.each(['arm64', 'x64'] as const)('identifies macOS %s while keeping production checks disabled', (arch) => {
    const target = updateConfig.updateTarget({ platform: 'darwin', arch, env: {}, resourcesPath: '' }, true)
    expect(target).toEqual({ ...mac, arch })
    expect(updateConfig.supportsUpdates(target, '1.1.0')).toBe(false)
  })
})

describe('secure stable releases', () => {
  it('uses the approved production key and rejects an offer signed with another key', async() => {
    const der = Buffer.from(updateConfig.trust.manifestSpki, 'base64')
    expect(createHash('sha256').update(der).digest('hex')).toBe(
      'e87b5a31359e7ff11950aa95f4a962cfda44250a47ec1386815606e10ea73059'
    )
    expect(updateConfig.supportsUpdates(windows, '1.0.0')).toBe(true)
    const { client } = fixture()
    await expect(client.check('1.0.0', windows, updateConfig.trust.manifestSpki, new AbortController().signal))
      .rejects.toMatchObject({ code: 'signature' })
  })

  it('selects the newest stable version and verifies exact manifest bytes with the pinned key', async() => {
    const { request, check } = fixture()
    await expect(check()).resolves.toEqual({
      version, notes: 'Synthetic release', artifact, url: rootUrl + tag + '/' + artifact.name
    })
    expect(request).toHaveBeenCalledTimes(3)
    for (const [, options] of request.mock.calls) {
      expect(options?.redirect).toBe('manual')
      expect(options?.credentials).toBe('omit')
      expect(new Headers(options?.headers).has('Authorization')).toBe(false)
    }
  })

  it('uses numeric SemVer precedence and never requests metadata for older or equal releases', async() => {
    const { request, check } = fixture({ releases: [release('v1.9.0'), release('v1.10.0')] })
    await expect(check('1.10.0')).resolves.toBe('current')
    expect(request).toHaveBeenCalledTimes(1)
    await expect(fixture().check('2.0.0')).resolves.toBe('current')
    const numeric = new GitHubUpdates(vi.fn(async() => Response.json([release('v1.9.0'), release('v1.10.0')])))
    await expect(numeric.check('1.9.0', windows, spki, new AbortController().signal))
      .rejects.toMatchObject({ code: 'release' })
  })

  it('rejects invalid signatures and metadata changed after signing', async() => {
    await expect(fixture({ proof: Buffer.alloc(64) }).check()).rejects.toMatchObject({ code: 'signature' })
    const tampered = Buffer.from(serialize().toString().replace('Synthetic', 'Different'))
    await expect(fixture({ bytes: tampered, proof: signature(serialize()) }).check()).rejects.toMatchObject({ code: 'signature' })
  })

  it('rejects signed data with duplicate fields, the wrong product or a mismatched release tag', async() => {
    for (const bytes of [
      Buffer.from(serialize().toString().replace('"schema":1', '"schema":1,"schema":1')),
      Buffer.from(serialize().toString().replace('com.markdowncore.app', 'com.unrelated.app')),
      Buffer.from(serialize().toString().replace('"tag":"v1.1.0"', '"tag":"v2.0.0"'))
    ]) await expect(fixture({ bytes }).check()).rejects.toMatchObject({ code: 'signature' })
  })

  it('requires a matching architecture and the exact published asset URL', async() => {
    await expect(fixture().check('1.0.0', { ...windows, arch: 'arm64' })).rejects.toMatchObject({ code: 'incompatible' })
    await expect(fixture({ assetUrl: 'https://github.com/example/other/releases/download/v1.1.0/fixture.exe' }).check())
      .rejects.toMatchObject({ code: 'release' })
    const redirected = fixture({ redirect: 'https://example.invalid/file' })
    await expect(redirected.check()).rejects.toMatchObject({ code: 'release' })
    expect(redirected.request.mock.calls.some(([url]) => String(url).includes('example.invalid'))).toBe(false)
  })

  it.each([appImage, deb])('selects the running Linux $kind and checks the published size before download', async(target) => {
    const assets = [makeArtifact(appImage), makeArtifact(deb)]
    const { check, request } = fixture({ target, assets })
    await expect(check()).resolves.toMatchObject({ artifact: makeArtifact(target) })
    expect(request.mock.calls.map(([url]) => String(url).split('/').at(-1))).toEqual([
      'releases?per_page=30&page=1', 'markdown-core-update-linux.json', 'markdown-core-update-linux.json.sig'
    ])
    await expect(fixture({ target, assets, assetSize: artifactBytes.length - 1 }).check())
      .rejects.toMatchObject({ code: 'integrity' })
  })

  it.each(['arm64', 'x64'] as const)('prefers macOS %s DMG and uses ZIP only for the same architecture', async(arch) => {
    const target = { ...mac, arch }
    const dmgs = [makeArtifact(mac), makeArtifact({ ...mac, arch: 'x64' })]
    const zip = makeArtifact({ ...target, kind: 'zip' })
    await expect(fixture({ target, assets: [zip, ...dmgs] }).check()).resolves.toMatchObject({ artifact: makeArtifact(target) })
    const other = dmgs.filter((item) => item.arch !== arch)
    await expect(fixture({ target, assets: [zip, ...other] }).check()).resolves.toMatchObject({ artifact: zip })
    await expect(fixture({ target, assets: other }).check()).rejects.toMatchObject({ code: 'incompatible' })
  })

  it('rejects a signed foreign package, wrong filename, schema and digest before transfer', async() => {
    const linux = makeArtifact(appImage)
    for (const bytes of [
      serialize('linux', [artifact]),
      serialize('linux', [{ ...linux, name: linux.name.replace('1.1.0.AppImage', '1.0.0.AppImage') }]),
      serialize('linux', [{ ...linux, sha256: 'f'.repeat(63) }]),
      Buffer.from(serialize('linux', [linux]).toString().replace('"schema":2', '"schema":1')),
      serialize()
    ]) await expect(fixture({ target: appImage, bytes }).check()).rejects.toMatchObject({ code: 'signature' })
  })

  it('reports a Windows-only release as incompatible for Linux without requesting Windows assets', async() => {
    const { request, check } = fixture({ target: deb, releases: [release(tag, [assetRow(artifact.name, artifact.size)])] })
    await expect(check()).rejects.toMatchObject({ code: 'incompatible' })
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('follows a bounded GitHub asset redirect without forwarding authorization', async() => {
    const url = rootUrl + tag + '/' + artifact.name
    const cdn = 'https://release-assets.githubusercontent.com/github-production-release-asset/1/test'
    const transport = vi.fn<typeof fetch>(async(url) => url === cdn
      ? response(artifactBytes)
      : new Response(null, { status: 302, headers: { location: cdn } }))
    const client = new GitHubUpdates(transport)
    await expect(client.asset(url, new AbortController().signal).then(r => r.text())).resolves.toBe(artifactBytes.toString())
    expect(transport.mock.calls.map(([address]) => address)).toEqual([url, cdn])
    expect(new Headers(transport.mock.calls[1][1]?.headers).has('Authorization')).toBe(false)
  })

  it('reports offline and rate limit outcomes without additional requests', async() => {
    const cancel = new AbortController()
    const offline = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'))
    await expect(new GitHubUpdates(offline).check('1.0.0', windows, spki, cancel.signal))
      .rejects.toMatchObject({ code: 'network' })
    expect(offline).toHaveBeenCalledTimes(1)
    const rateLimit = vi.fn<typeof fetch>(async() => new Response(null, { status: 429 }))
    await expect(new GitHubUpdates(rateLimit).check('1.0.0', windows, spki, cancel.signal))
      .rejects.toMatchObject({ code: 'rate-limit' })
    expect(rateLimit).toHaveBeenCalledTimes(1)
  })
})

describe('verified staging', () => {
  const offer = { version, notes: 'Synthetic', artifact, url: rootUrl + tag + '/' + artifact.name }

  it('stages verified bytes and detects changes before an installer can use them', async() => {
    const { client, check } = fixture()
    const dir = await temp()
    const progress = vi.fn()
    const verified = await check()
    if (typeof verified === 'string') throw new Error('Expected a signed offer')
    const file = await downloadArtifact(client, dir, verified, new AbortController().signal, progress, vi.fn())
    expect(path.dirname(path.dirname(file))).toBe(dir)
    expect(progress).toHaveBeenLastCalledWith(100)
    await verifyArtifact(file, artifact)
    const changed = Buffer.from(artifactBytes)
    changed[0] ^= 1
    await writeFile(file, changed)
    await expect(verifyArtifact(file, artifact)).rejects.toThrow('Artifact mismatch')
  })

  it('rejects same-size modified downloads and removes interrupted and canceled downloads', async() => {
    const dir = await temp()
    const modified = Buffer.from(artifactBytes)
    modified[0] ^= 1
    const client = new GitHubUpdates(vi.fn(async() => response(modified)))
    await expect(downloadArtifact(client, dir, offer, new AbortController().signal, vi.fn(), vi.fn()))
      .rejects.toMatchObject({ code: 'integrity' })

    const interrupted = new GitHubUpdates(vi.fn(async() => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(Uint8Array.from(artifactBytes.subarray(0, 4)))
        controller.error(new Error('Connection interrupted'))
      }
    }))))
    await expect(downloadArtifact(interrupted, dir, offer, new AbortController().signal, vi.fn(), vi.fn()))
      .rejects.toMatchObject({ code: 'network' })

    const cancel = new AbortController()
    const canceled = new GitHubUpdates(vi.fn<typeof fetch>(async(_, init) => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(Uint8Array.from(artifactBytes.subarray(0, 4)))
        init?.signal?.addEventListener('abort', () => controller.error(new Error('Stopped')), { once: true })
      }
    }))))
    await expect(downloadArtifact(canceled, dir, offer, cancel.signal, () => cancel.abort(), vi.fn()))
      .rejects.toMatchObject({ code: 'network' })
    expect(await readdir(dir)).toEqual([])
  })

  it('hands the staged path to NSIS exactly once in update mode', () => {
    const child = Object.assign(new EventEmitter(), { pid: 4200, unref: vi.fn() })
    vi.mocked(spawn).mockReturnValueOnce(child as unknown as ReturnType<typeof spawn>)
    const file = path.join(tmpdir(), 'staged update.exe')
    const reportFailure = vi.fn()
    launchNsisUpdate(file, reportFailure)
    expect(spawn).toHaveBeenCalledExactlyOnceWith(file, ['--updated'], { detached: true, stdio: 'ignore' })
    expect(child.unref).toHaveBeenCalledOnce()
    expect(reportFailure).not.toHaveBeenCalled()
  })

  it('rejects a failed NSIS spawn without retrying the installer', () => {
    vi.mocked(spawn).mockClear()
    const child = Object.assign(new EventEmitter(), { pid: undefined, unref: vi.fn() })
    vi.mocked(spawn).mockReturnValueOnce(child as unknown as ReturnType<typeof spawn>)
    const file = path.join(tmpdir(), 'staged update.exe')
    const reportFailure = vi.fn()
    expect(() => launchNsisUpdate(file, reportFailure)).toThrow('install')
    child.emit('error', new Error('Unable to start'))
    expect(spawn).toHaveBeenCalledOnce()
    expect(child.unref).not.toHaveBeenCalled()
    expect(reportFailure).not.toHaveBeenCalled()
  })
})

describe('verified handoff', () => {
  const invoke = async(action: string) => {
    const handler = ports.handlers.get('mt::updates::' + action)
    if (!handler) throw new Error('Missing test IPC handler: ' + action)
    return handler({ sender: {} })
  }

  async function stage(target: UpdateTarget, quitForUpdate = vi.fn()) {
    const root = await temp()
    const selected = makeArtifact(target)
    const { request } = fixture({ target })
    updateConfig.trust.manifestSpki = spki
    vi.mocked(updateConfig.updateTarget).mockReturnValue(target)
    vi.stubGlobal('fetch', request)
    const prefs = path.join(root, 'preferences.json')
    const contents = '{"automaticUpdateChecks":false,"language":"pt","codeFontSize":17}'
    await writeFile(prefs, contents)
    registerUpdates({
      paths: { userDataPath: root },
      preferences: { getItem: () => false },
      sessionHost: { quitForUpdate }
    } as unknown as Accessor)
    await invoke('check')
    await invoke('download')
    expect(await invoke('get')).toMatchObject({
      phase: 'ready', manifestVerified: true, integrityVerified: true
    } satisfies Partial<UpdateSnapshot>)
    const cache = path.join(root, 'update-downloads')
    const [dir] = await readdir(cache)
    return { file: path.join(cache, dir, selected.name), assertPreferences: async() => {
      expect(await readFile(prefs, 'utf8')).toBe(contents)
    } }
  }

  it('rejects a setup modified during document close and clears its verified state', async() => {
    const quitForUpdate = vi.fn()
    const { file } = await stage(windows, quitForUpdate)
    quitForUpdate.mockImplementation(async(verify: () => Promise<(() => void) | null>) => {
      await writeFile(file, Buffer.alloc(artifactBytes.length))
      expect(await verify()).toBeNull()
      return true
    })
    await invoke('use-download')
    expect(quitForUpdate).toHaveBeenCalledOnce()
    expect(spawn).not.toHaveBeenCalled()
    expect(await invoke('get')).toMatchObject({ phase: 'error', error: 'integrity', integrityVerified: false })
    expect(await readdir(path.dirname(path.dirname(file)))).toEqual([])
  })

  const manualTargets: UpdateTarget[] = [{ ...windows, kind: 'portable' }, { ...windows, kind: 'zip' }, deb]
  it.each(manualTargets)('reveals an intact $kind download and refuses modified bytes', async(target) => {
    const quitForUpdate = vi.fn()
    const { file, assertPreferences } = await stage(target, quitForUpdate)
    await invoke('use-download')
    expect(ports.showItemInFolder).toHaveBeenCalledExactlyOnceWith(file)
    await writeFile(file, Buffer.alloc(artifactBytes.length))
    await invoke('use-download')
    expect(ports.showItemInFolder).toHaveBeenCalledOnce()
    expect(quitForUpdate).not.toHaveBeenCalled()
    expect(spawn).not.toHaveBeenCalled()
    expect(await invoke('get')).toMatchObject({ phase: 'error', error: 'integrity', integrityVerified: false })
    await assertPreferences()
  })

  it('reveals a verified AppImage only after the safe close transaction succeeds', async() => {
    const quitForUpdate = vi.fn().mockResolvedValueOnce(false)
    const { file, assertPreferences } = await stage(appImage, quitForUpdate)
    await invoke('use-download')
    expect(ports.showItemInFolder).not.toHaveBeenCalled()
    expect(await invoke('get')).toMatchObject({ phase: 'ready' })

    quitForUpdate.mockImplementation(async(verify: () => Promise<(() => void) | null>) => {
      const reveal = await verify()
      expect(ports.showItemInFolder).not.toHaveBeenCalled()
      expect(reveal).toBeTypeOf('function')
      reveal?.()
      return true
    })
    await invoke('use-download')
    expect(ports.showItemInFolder).toHaveBeenCalledExactlyOnceWith(file)
    expect(spawn).not.toHaveBeenCalled()
    await assertPreferences()
  })

  it('does not contact GitHub or stage a package on macOS even after explicit IPC actions', async() => {
    const root = await temp()
    const { request } = fixture({ target: mac })
    vi.mocked(updateConfig.updateTarget).mockReturnValue(mac)
    vi.stubGlobal('fetch', request)
    registerUpdates({ paths: { userDataPath: root }, preferences: { getItem: () => true } } as unknown as Accessor)
    await invoke('check')
    await invoke('download')
    await invoke('use-download')
    expect(await invoke('get')).toMatchObject({ platform: 'darwin', arch: 'arm64', phase: 'disabled' })
    expect(request).not.toHaveBeenCalled()
    expect(await readdir(root)).toEqual([])
  })
})

describe('update notice', () => {
  const invoke = async(action: string) => ports.handlers.get('mt::updates::' + action)?.({ sender: {} })

  function start(root: string, request = fixture().request) {
    ports.handlers.clear()
    updateConfig.trust.manifestSpki = spki
    vi.mocked(updateConfig.updateTarget).mockReturnValue(windows)
    vi.stubGlobal('fetch', request)
    registerUpdates({ paths: { userDataPath: root }, preferences: { getItem: () => true } } as unknown as Accessor)
    return request
  }
  // Waits for the startup timer, then runs it and whatever it schedules within a day.
  const automaticCheck = async(request: typeof fetch) => {
    while (!vi.getTimerCount()) await new Promise((resolve) => setImmediate(resolve))
    expect(request).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000)
    vi.useRealTimers()
    await vi.waitFor(async() => expect(await invoke('get')).toMatchObject({ phase: 'available' }))
  }

  afterEach(() => { vi.useRealTimers() })

  it('offers a background find to one window, once, and remembers its dismissal across restarts', async() => {
    const root = await temp()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const request = start(root)
    await automaticCheck(request)

    expect(await invoke('claim-notice')).toBe(version)
    expect(await invoke('claim-notice')).toBeNull()
    await invoke('dismiss-notice')
    await vi.waitFor(async() => expect(await readFile(path.join(root, 'update-dismissed'), 'utf8')).toBe(version))
    expect(request.mock.calls.every(([url]) => !String(url).endsWith('.exe'))).toBe(true)

    await rm(path.join(root, 'update-last-checked'))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    await automaticCheck(start(root))
    expect(await invoke('claim-notice')).toBeNull()
  })

  it('never raises a notice for a manual check, an up-to-date app or a failed connection', async() => {
    const manual = await temp()
    start(manual)
    await invoke('check')
    expect(await invoke('get')).toMatchObject({ phase: 'available' })
    expect(await invoke('claim-notice')).toBeNull()

    const offline = await temp()
    start(offline, vi.fn<typeof fetch>().mockRejectedValue(new Error('offline')))
    await invoke('check')
    expect(await invoke('get')).toMatchObject({ phase: 'error', error: 'network' })
    expect(await invoke('claim-notice')).toBeNull()

    const current = await temp()
    start(current, vi.fn<typeof fetch>(async() => Response.json([release('v1.0.0')])))
    await invoke('check')
    expect(await invoke('get')).toMatchObject({ phase: 'current' })
    expect(await invoke('claim-notice')).toBeNull()
  })
})
