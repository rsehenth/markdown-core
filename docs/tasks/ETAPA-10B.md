# Stage 10B — macOS adaptation

**Status: prepared, not built and not homologated. Awaiting the owner's review.** Branch `dev/1.1.0`, from `2d240d53`. No Mac was available, so no macOS binary was produced, run or tested. Nothing was pushed, tagged, signed with a production key or published; release 1.0.0 is unchanged.

## Scope delivered

Most macOS behavior is inherited from MarkText and was kept: application menu with About, Services, Hide and Quit, Dock menu, Command shortcuts, `open-file` (Finder), `activate` (Dock reopen), single-instance lock, hidden-inset title bar, PDF export and printing through Electron, and `~/Library/Application Support/Markdown Core` as the profile. The application and document `.icns` files already carry the Markdown Core icon; the bundle identifier stays `com.markdowncore.app`. The macOS keymap defines the same 94 commands as the Windows one.

Changes:

| Area           | Change                                                                                                                                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Signing        | `mac.identity: '-'`: explicit ad-hoc signature. Without it electron-builder 26 skips signing, leaving the modified bundle without a valid signature.                                                                                     |
| Document types | All supported formats are declared (`mkd`, `mkdn`, `txt`, `text`, `log`, `ini`, `cfg`, `conf` were missing), with `LSHandlerRank: Alternate`, so existing default applications are not taken over. `mmd`, `mdtxt` and `mdtext` are kept. |
| Privacy        | Removed the unused camera usage description.                                                                                                                                                                                             |
| Build scripts  | `build:mac:x64` and `build:mac:arm64` rebuild the native modules for the requested architecture.                                                                                                                                         |
| Portable mode  | Disabled on macOS: the folder would sit inside the signed bundle and be deleted when the application is replaced. `--user-data-dir` still works.                                                                                         |
| Text           | The file-association and update notices now describe macOS. Translated in English and Portuguese; English in the other locales, as before.                                                                                               |
| CI             | New `.github/workflows/macos-build.yml`.                                                                                                                                                                                                 |

## Distribution

Separate Apple Silicon (`arm64`) and Intel (`x64`) packages, no Universal binary: `markdown-core-mac-{arm64,x64}-1.1.0.{dmg,zip}`. **No package exists yet**, so there are no sizes or SHA-256 values; the workflow records both.

Requirements: macOS 13 Ventura or later (Electron 45 dropped macOS 12), on the matching processor.

## Building

Each architecture must be built on matching hardware: Electron and the ripgrep binary (`@vscode/ripgrep-darwin-<arch>`) are installed for the host only. The `--arch` flag alone does not make a cross-build complete.

The workflow runs on `macos-15` (arm64) and `macos-15-intel` (x64), with read-only permissions and no publishing. It builds, checks the bundle identifier, ad-hoc signature, architecture of the executable, `ced`, `keytar`, `native-keymap` and ripgrep, starts the packaged application with `--version`, verifies the DMG and ZIP, records sizes and SHA-256, uploads the packages for 14 days and then runs targeted E2E specs.

It has never run. GitHub offers `workflow_dispatch` only for files on the default branch, so from `dev/1.1.0` the trigger is a push to the dedicated branch `ci/macos-build`, which needs the owner's authorization. A successful run would still not be homologation on a real Mac.

The inherited `PR Build` workflow also builds macOS on pull requests; electron-builder skips signing there, so those artifacts are not the ones described here.

## Welcome Board

The logic is unchanged. macOS has no installer marker, so the guide behaves like the AppImage: first run, and after a version change with "What's New". Help reopens it, and opened documents are never replaced.

- Installing from the DMG and replacing the application by hand are the same operation (a copy). The profile lives outside the bundle, so preferences survive both, and removing the application does not remove them.
- **Reinstalling the same version is not detected.** Detecting it would need a marker written by an installer, which a DMG or ZIP does not have. No workaround was added.
- A copy run directly from the mounted DMG uses the same profile as an installed one.

## Signing, notarization and updates

The packages are ad-hoc signed and **not notarized**: they are development builds, not a supported distribution. Gatekeeper will block a downloaded copy; a tester can allow that one application under System Settings > Privacy & Security. Do not disable Gatekeeper or SIP. Because the ad-hoc identity changes with each build, Keychain may ask again for access to stored credentials.

A future signed distribution needs:

1. An Apple Developer Program membership and a Developer ID Application certificate, provided to the build as `CSC_LINK` / `CSC_KEY_PASSWORD`.
2. Removing `mac.identity: '-'`, setting `mac.notarize: true`, and providing `APPLE_API_KEY`, `APPLE_API_KEY_ID` and `APPLE_API_ISSUER`.
3. A review of the entitlements. The main executable uses electron-builder's default set; helpers inherit `build/mac/entitlements.mac.plist`, which also allows DYLD environment variables (inherited from MarkText).
4. Verification with `codesign --verify`, `spctl --assess` and `xcrun stapler validate` on a clean Mac.

The signed ECDSA update manifest does not replace Apple signing or notarization. macOS updates stay disabled: `updateKind()` returns `null` outside packaged Windows, and the manifest parser accepts only `win32` artifacts. Update architecture and public key are unchanged; support is deferred to Stage 10C.

## Security audit

`pnpm audit` on 2026-12-23: production 0 critical, 2 high, 7 moderate; full workspace 0 critical, 13 high, 33 moderate, 2 low. No dependency was changed.

| Advisory                                                                                                                                   | Assessment                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `plist` < 5.0.1, [GHSA-rwwr-mcmf-whxp](https://github.com/advisories/GHSA-rwwr-mcmf-whxp) (the pending item on the macOS packaging path)   | **Not affected.** The flaw is in the binary plist parser, `parseBinary`. The installed 3.1.0 and 3.1.1 contain only the XML parser and builder. It is also build-time only. The audit will keep reporting it by version range. |
| `es-toolkit` < 1.53.1, [GHSA-mc5p-3gj7-h877](https://github.com/advisories/GHSA-mc5p-3gj7-h877), shipped through Mermaid on every platform | The flaw is in `compat` `template`; Mermaid's build imports `clone`, `memoize` and `merge`. Not reached. An override to 1.53.1 is possible but changes a shared dependency, so it needs the owner's approval.                  |
| `parse5`                                                                                                                                   | Website toolchain only.                                                                                                                                                                                                        |
| Other high findings (`glob`, `zod`, `body-parser`, `undici`, `ws`, `domutils`)                                                             | Website or lint tooling, not in the desktop package.                                                                                                                                                                           |

Sandbox, context isolation, IPC validation and the network policy are unchanged.

## Validation

Windows, Node.js 24.24.0:

| Check                                                                                                                                                      | Result                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Unit: `file-associations-registry` (new macOS document-type case), `windows-file-association`, `language-registries`, `locale-validation`, `welcome-state` | 109 passed                    |
| Typecheck                                                                                                                                                  | passed                        |
| ESLint on changed TypeScript                                                                                                                               | 0 errors, 2 existing warnings |
| electron-builder configuration against its schema; workflow YAML parse                                                                                     | passed                        |
| `pnpm run build:unpack`                                                                                                                                    | passed                        |
| E2E `launch`, `welcome-about-print`                                                                                                                        | 6 passed                      |

Linux was not re-run: the only runtime change is a `darwin` condition and two notice strings.

### Pending, needs a Mac or a remote run

Native module compilation on both architectures; DMG/ZIP generation and integrity; startup; Welcome Board; open, edit and save; line numbers and highlighting; themes; Command shortcuts; Finder opening with the app closed and running; Dock reopen after closing all windows; dialogs; PDF export and the system print dialog; the Open With list and unchanged defaults; Keychain; offline use.
