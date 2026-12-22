import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import { UpdateFailure } from './github'

const exec = promisify(execFile)
const signatureCommand = Buffer.from(
  String.raw`$ErrorActionPreference = 'Stop'
$proof = Microsoft.PowerShell.Security\Get-AuthenticodeSignature -LiteralPath $env:MARKDOWN_CORE_UPDATE_FILE
if ($proof.Status -ne 'Valid' -or !$proof.SignerCertificate -or $proof.SignatureType -ne 'Authenticode') { exit 1 }
$sha = [Security.Cryptography.SHA256]::Create()
[Console]::Write([BitConverter]::ToString($sha.ComputeHash($proof.SignerCertificate.RawData)).Replace('-', '').ToLowerInvariant())
`, 'utf16le'
).toString('base64')

export async function verifyWindowsSigner(file: string, certificateSha256: string): Promise<void> {
  const executable = path.join(process.env.SystemRoot ?? 'C:\\Windows',
    'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  try {
    const { stdout, stderr } = await exec(executable, [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', signatureCommand
    ], {
      env: {
        SystemRoot: process.env.SystemRoot,
        PSModulePath: path.join(path.dirname(executable), 'Modules'),
        MARKDOWN_CORE_UPDATE_FILE: file
      },
      windowsHide: true,
      timeout: 20_000,
      maxBuffer: 4096
    })
    if (!stderr && stdout === certificateSha256) return
  } catch {
    // Signature tooling failures must reject the artifact.
  }
  throw new UpdateFailure('authenticode')
}

export async function prepareNsisLaunch(file: string, reportFailure: () => void): Promise<() => void> {
  const mod = await import('electron-updater')
  const { NsisUpdater } = mod.default ?? mod
  class VerifiedNsisUpdater extends NsisUpdater {
    override get installerPath(): string {
      return file
    }

    launch(): void {
      if (!this.doInstall({ isSilent: false, isForceRunAfter: false, isAdminRightsRequired: false }))
        throw new UpdateFailure('install')
    }
  }

  // Discovery and verification belong to Markdown Core. Reuse the NSIS handoff only.
  const updater = new VerifiedNsisUpdater()
  updater.logger = null
  updater.autoDownload = false
  updater.autoInstallOnAppQuit = false
  updater.autoRunAppAfterInstall = false
  updater.on('error', reportFailure)
  return () => updater.launch()
}
