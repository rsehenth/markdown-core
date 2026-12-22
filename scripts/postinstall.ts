#!/usr/bin/env node
/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-require-imports */
// @ts-nocheck
/**
 * Cross-platform postinstall: patch native-keymap for C++20, download Electron,
 * rebuild all native modules for Electron's ABI, generate locale files.
 *
 * The frozen workspace install provides native module sources. This script
 * verifies the locked Electron binary before rebuilding native modules.
 *
 * Monorepo layout: the Electron desktop app lives in packages/desktop with
 * its own node_modules (workspace-local deps are not hoisted to the root —
 * `shamefully-hoist=true` only flattens transitive deps). All Electron-related
 * lookups (binary, install.js, native-keymap, electron-rebuild, patch-package)
 * therefore resolve under packages/desktop/node_modules. patch-package and
 * electron-rebuild also run with cwd=packages/desktop so that `patches/` and
 * the local package.json are picked up correctly.
 */

const { execFileSync, execSync } = require('child_process')
const path = require('path')
const fs = require('fs')

const repoRoot = path.join(__dirname, '..')
const desktopRoot = path.join(repoRoot, 'packages', 'desktop')

function run(cmd, opts = {}) {
  const { cwd = repoRoot, env = {} } = opts
  execSync(cmd, { stdio: 'inherit', cwd, env: { ...process.env, ...env } })
}

// patch-package and electron-rebuild are locally installed; call their
// node_modules/.bin entries directly (hoisted by shamefully-hoist=true).
const ext = process.platform === 'win32' ? '.cmd' : ''
const patchPackageBin = path.join(desktopRoot, 'node_modules', '.bin', `patch-package${ext}`)
const electronRebuildBin = path.join(desktopRoot, 'node_modules', '.bin', `electron-rebuild${ext}`)

// Download the locked Electron version with the checksums in its npm package.
const electronRoot = fs.realpathSync.native(path.join(desktopRoot, 'node_modules', 'electron'))
const modulesRoot = fs.realpathSync.native(path.join(repoRoot, 'node_modules'))
const relativeElectronRoot = path.relative(modulesRoot, electronRoot)
if (!relativeElectronRoot || relativeElectronRoot.startsWith('..') || path.isAbsolute(relativeElectronRoot)) {
  throw new Error('Electron package must resolve inside the workspace installation')
}

const { version } = require(path.join(electronRoot, 'package.json'))
const platform = process.env.ELECTRON_INSTALL_PLATFORM || process.env.npm_config_platform || process.platform
const binary =
  platform === 'win32' ? 'electron.exe' :
    platform === 'darwin' || platform === 'mas' ? 'Electron.app/Contents/MacOS/Electron' : 'electron'
const distDir = path.join(electronRoot, 'dist')
const pathFile = path.join(electronRoot, 'path.txt')
const isComplete = () => {
  try {
    return fs.readFileSync(path.join(distDir, 'version'), 'utf8').trim().replace(/^v/, '') === version &&
      fs.readFileSync(pathFile, 'utf8').trim() === binary &&
      fs.existsSync(path.join(distDir, binary)) &&
      (!(platform === 'darwin' || platform === 'mas') ||
        fs.existsSync(path.join(distDir, 'Electron.app', 'Contents', 'Frameworks')))
  } catch {
    return false
  }
}

if (!isComplete()) {
  fs.rmSync(distDir, { recursive: true, force: true })
  fs.rmSync(pathFile, { force: true })
  console.log('Downloading locked Electron binary...')
  const downloadEnv = { ...process.env }
  for (const name of Object.keys(downloadEnv)) {
    if (/^(?:npm_config_)?electron_(?:mirror|nightly_mirror|custom_dir|custom_filename|use_remote_checksums|override_dist_path)$/i.test(name))
      delete downloadEnv[name]
  }
  execFileSync(process.execPath, [path.join(electronRoot, 'install.js')], {
    cwd: desktopRoot,
    env: downloadEnv,
    stdio: 'inherit'
  })
  if (!isComplete()) throw new Error('Electron installation did not produce the locked runtime')
}

// ── 3. Apply C++20 patch to native-keymap (patches/ lives in packages/desktop) ──
console.log('Applying patches...')
run(`"${patchPackageBin}"`, { cwd: desktopRoot })

// ── 4. Rebuild native modules for Electron ABI ──────────────────────────────
console.log('Rebuilding native modules for Electron...')
run(`"${electronRebuildBin}" -f`, { cwd: desktopRoot })

// ── 5. Generate minified locale files ───────────────────────────────────────
console.log('Minifying locales...')
run('pnpm tsx scripts/minify-locales.ts')

// ── 6. Emit @muyajs/core typings ────────────────────────────────────────────
// The package's `exports` map points at TS source and it ships no built
// typings, so the desktop tsconfig resolves `@muyajs/core` to `lib/types`.
// `pnpm typecheck` regenerates them, but an IDE opened straight after install
// would otherwise see an unresolved import.
console.log('Emitting muya typings...')
run('pnpm --filter @muyajs/core build:types')
