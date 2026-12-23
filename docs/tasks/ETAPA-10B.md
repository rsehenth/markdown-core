# Stage 10B — macOS adaptation

**Status: built and checked on GitHub macOS runners, not homologated on a real Mac. Awaiting the owner's review.** Development branch `dev/1.1.0`, from `2d240d53`. With the owner's authorization, a sanitized snapshot was pushed to `ci/macos-build` to run the workflow. No tag or release was created, `main` and release 1.0.0 are unchanged, and no production key was used.

The [Stage 10C technical approval](ETAPA-10C.md) leaves macOS experimental. Production update offers remain disabled pending real-Mac homologation, Developer ID signing and Apple notarization.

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

Separate Apple Silicon (`arm64`) and Intel (`x64`) packages, no Universal binary. Requirements: macOS 13 Ventura or later, on the matching processor.

| File                                |       Bytes | SHA-256                                                            |
| ----------------------------------- | ----------: | ------------------------------------------------------------------ |
| `markdown-core-mac-arm64-1.1.0.dmg` | 169,143,662 | `046f2559535a8001c8f46b98c995cac2f98dff43d10957eec30033fa17228961` |
| `markdown-core-mac-arm64-1.1.0.zip` | 163,797,465 | `9396b90efe32dfbd41c72d6181e0ab8f1bfb7cd84aa93468b8dfabf6ddcb916c` |
| `markdown-core-mac-x64-1.1.0.dmg`   | 175,213,240 | `928e8db941857cb0d7e8ba754e2ee12e485985b689ace0128581a03e997ece4c` |
| `markdown-core-mac-x64-1.1.0.zip`   | 169,904,825 | `c7566a83e73fd865bd6a3c52de2d90e84a86d7ef072a5c75b4fb83f9294b64de` |

The arm64 files come from [run 51301196131](https://github.com/rsehenth/markdown-core/actions/runs/51301196131) (snapshot `1410b745`) and the x64 files from [run 51304819833](https://github.com/rsehenth/markdown-core/actions/runs/51304819833) (snapshot `5a086e92`). The two snapshots differ only in two E2E specs, so the application source is the same. The workflow artifacts expire on 2027-01-06 and can be downloaded by any signed-in GitHub user. Builds are not byte-reproducible.

## Building

Each architecture must be built on matching hardware: Electron and the ripgrep binary (`@vscode/ripgrep-darwin-<arch>`) are installed for the host only. The `--arch` flag alone does not make a cross-build complete.

The workflow runs on `macos-15` (arm64) and `macos-15-intel` (x64), standard runners that are free for public repositories, with read-only permissions, no repository secrets and no publishing. It builds, checks the bundle identifier, ad-hoc signature and architecture, installs a copy from the DMG and from the ZIP, loads the packaged `ced`, `keytar` and `native-keymap` with the same Electron version, starts the packaged application and opens a document through LaunchServices, records sizes and SHA-256, uploads the packages and runs targeted E2E specs.

GitHub offers `workflow_dispatch` only for files on the default branch, so the trigger used is a push to `ci/macos-build`. That historical branch is a sanitized snapshot for runner qualification.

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
| `es-toolkit` < 1.53.1, [GHSA-mc5p-3gj7-h877](https://github.com/advisories/GHSA-mc5p-3gj7-h877), shipped through Mermaid on every platform | The flaw is in `compat` `template`; Mermaid's build does not import it. Not reached. An override to 1.53.1 is possible but changes a shared dependency, so it needs the owner's approval.                                      |
| `parse5`                                                                                                                                   | Website toolchain only.                                                                                                                                                                                                        |
| Other high findings (`glob`, `zod`, `body-parser`, `undici`, `ws`, `domutils`)                                                             | Website or lint tooling, not in the desktop package.                                                                                                                                                                           |

### Reachability evidence

|                     | `plist`                                                                                                    | `es-toolkit`                                                                                                                                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identifiers         | GHSA-rwwr-mcmf-whxp, CVE-2026-124078, high (CVSS 7.5)                                                      | GHSA-mc5p-3gj7-h877, CVE-2026-144776, high (CVSS 8.1)                                                                                                                                                                                                                                  |
| Affected / fixed    | `< 5.0.1` / `5.0.1`                                                                                        | `>= 1.26.0, < 1.53.1` / `1.53.1`                                                                                                                                                                                                                                                       |
| Installed           | 3.1.0, 3.1.1 (build tooling only)                                                                          | 1.47.1, only through `mermaid@12.2.0`                                                                                                                                                                                                                                                  |
| Vulnerable function | `parseBinary`                                                                                              | `template` from `es-toolkit/compat`                                                                                                                                                                                                                                                    |
| Evidence            | Both versions export only `parse` and `build`; no `parseBinary` or `bplist` code exists in either package. | Mermaid's core build imports only `clone`, `isEmpty`, `memoize` and `merge`. Desktop and Muya sources do not import `es-toolkit`. The built renderer contains no `es-toolkit` template code (the only `template` implementation in it is Underscore's, used by the sequence diagrams). |

This is a static analysis of the locked versions. It must be repeated if Mermaid or the packaging tools are updated.

Sandbox, context isolation, IPC validation and the network policy are unchanged.

## Validation

### macOS runners (macOS 15)

| Check                                                 | arm64 (`1410b745`)  | x64 (`5a086e92`) |
| ----------------------------------------------------- | ------------------- | ---------------- |
| Native module compilation, DMG and ZIP                | passed              | passed           |
| Bundle identifier, minimum macOS 13.0, document types | passed              | passed           |
| Ad-hoc signature of the built, DMG and ZIP copies     | passed              | passed           |
| Executable, native modules and ripgrep architecture   | passed              | passed           |
| Packaged `ced`, `keytar`, `native-keymap` load        | passed              | passed           |
| Packaged application starts and opens the document    | passed              | passed           |
| Targeted E2E (20 tests)                               | 18 passed, 2 failed | 20 passed        |

The two arm64 failures were defects in the specs, seen identically on x64 in the first run and fixed afterwards: the theme spec emitted the preference on a channel the application no longer listens to (it failed on Windows too), and the About spec looked only in Help, while macOS lists About in the application menu. The corrected specs have **not run on arm64 macOS**: GitHub cancelled that job twice because no arm64 runner accepted it (capacity constraint), before any step.

The E2E specs run the development Electron with the built application code, not the packaged bundle.

### Windows, Node.js 24.24.0

| Check                                                                                                                                                      | Result                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Unit: `file-associations-registry` (new macOS document-type case), `windows-file-association`, `language-registries`, `locale-validation`, `welcome-state` | 109 passed                            |
| Typecheck; ESLint on changed TypeScript                                                                                                                    | passed; 0 errors, 2 existing warnings |
| `pnpm run build:unpack`                                                                                                                                    | passed                                |
| E2E `themes`, `welcome-about-print` with the corrected specs; `launch`                                                                                     | 11 passed                             |

Linux was not re-run: the only runtime change is a `darwin` condition and two notice strings.

### Pending, needs a real Mac

Gatekeeper behavior on a downloaded copy; installation by hand from the DMG; Finder double-click with the app closed and running; Dock reopen after closing all windows; native dialogs; Command shortcuts typed by a person; the system print dialog; the Open With list and unchanged defaults; Keychain prompts; macOS 13 and 14.
