import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { generateAppRunScript } = require('app-builder-lib/out/targets/appimage/appImageUtil.js') as {
  generateAppRunScript: (config: Record<string, string>) => string
}

const script = generateAppRunScript({
  ExecutableName: 'markdown-core',
  ProductName: 'Markdown Core',
  ProductFilename: 'markdown-core',
  DesktopFileName: 'markdown-core.desktop',
  ResourceName: 'appimagekit-markdown-core'
})

describe('AppImage AppRun sandbox handling', () => {
  it('never disables the sandbox automatically', () => {
    expect(script).not.toContain('NO_SANDBOX=(--no-sandbox)')
    expect(script).not.toMatch(/exec "\$BIN" "\$\{NO_SANDBOX\[@\]\}"/)
    expect(script).toContain('exec "$BIN" "${args[@]}"')
  })

  it('fails with a clear message when unprivileged user namespaces are unavailable', () => {
    expect(script).toContain('unshare -Ur true')
    expect(script).toContain('cannot start securely')
    expect(script).toContain('install the DEB package')
    expect(script).toContain('trap - EXIT')
  })
})
