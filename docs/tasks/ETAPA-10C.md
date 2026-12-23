# Stage 10C — Secure multiplatform updates

**Technically approved by the owner and closed on 2026-12-23.** The Stage 10C worktree was advanced to the local `dev/1.1.0` tip `101ede85` before implementation. The preceding approval records are Stage 10A.0 (`dec102af`, `3463535a`) and Stage 10A (`2d240d53`). Stage 10B is recorded at `101ede85`. macOS remains experimental until real-Mac homologation, Developer ID signing and Apple notarization. Stage 10D remains subject to separate authorization.

## Release and trust contract

| Platform          | Supported package targeting                   | Release metadata                                                                                                   |
| ----------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Windows x64       | NSIS, portable executable, ZIP                | Canonical schema 1 `markdown-core-update.json` and `markdown-core-update.json.sig`                                 |
| Linux x64         | AppImage, DEB                                 | Canonical schema 2 `markdown-core-update-linux.json` and `markdown-core-update-linux.json.sig`                     |
| macOS ARM64 / x64 | DMG, ZIP on the running binary's architecture | Canonical schema 2 `markdown-core-update-mac.json` and `markdown-core-update-mac.json.sig`; production gate closed |

The published 1.0.0 verifier accepts Windows artifacts only. Its canonical serialization check also rejects additional fields or a changed schema. Keep the exact Windows format and its detached signature at the legacy asset names. A release may carry all three platform manifests and their packages. The legacy updater reads only the Windows pair. Previously recognized Windows ARM64 schema entries remain supported for separately qualified packages.

The updater selects the highest published stable release in `rsehenth/markdown-core`, then requests the manifest pair for the target platform only. It declines equal and older versions, unknown package combinations, and packages outside the target architecture and format. If the latest release lacks that platform or format, Settings reports incompatibility; the updater does not seek an older release. Schema 2 signs the platform at the top level and on each artifact. Only canonical filenames derived from the signed version and target are valid.

The owner-approved P-256 SPKI and detached 64-byte IEEE P1363 ECDSA/SHA-256 format are preserved. The published asset name, URL and size must match before an offer appears. The manifest provides the expected SHA-256; the updater checks the actual bytes after the bounded transfer and rechecks before handoff. Background discovery requires the existing `automaticUpdateChecks` opt-in. Transfers need explicit user action. The scripts prepare and verify a selected platform and retain the existing approved external signer interface. The production PKCS#8 remained in the owner's exclusive custody. No production signature, push, tag change or release was made.

## Installation and profiles

- Windows keeps the same distribution detection and handoff. NSIS uses the safe-close transaction before it starts the verified installer; portable and ZIP reveal the verified file for manual replacement.
- Packaged Linux x64 detects AppImage via the absolute path in `APPIMAGE` and the application's resources under `APPDIR`. DEB uses the existing installation marker. AppImage confirmation starts the safe-close transaction. After re-verification it reveals the package, then quits. The user waits for Markdown Core to exit, replaces the AppImage and gives the new file execute permission. The DEB flow reveals the re-verified package and directs the user to quit before opening it with the system installer. Ordinary quit prompts for unsaved changes. Cancel leaves the modified document open, and Save writes the changes before exit. Markdown Core never invokes a privileged tool or overwrites a running package.
- The macOS verifier prefers a DMG, then a ZIP for the same architecture if the signed manifest has no DMG for it. Both use manual replacement, preserving the external profile. The main-process production gate blocks both manual and opted-in automatic checks on macOS. Release manifest signatures and Apple notarization are separate checks.
- Updates do not migrate or rewrite `preferences.json`. The app stores updater history and staged downloads in the existing user data directory. All 14 bundled locales translate the update strings added or revised in Stage 10C. The closure localized only those strings in the remaining 12 catalogs and preserved the English and Brazilian Portuguese files byte for byte.

## Stage 10B macOS packages retained locally

Saved the two original workflow artifacts under the ignored `dist/stage-10b/` directory, including each workflow's checksum file. All four distributions were independently measured and hashed on Windows. They match the [Stage 10B inventory](ETAPA-10B.md#distribution).

| Local file under `dist/stage-10b/`        |       Bytes | SHA-256                                                            |
| ----------------------------------------- | ----------: | ------------------------------------------------------------------ |
| `arm64/markdown-core-mac-arm64-1.1.0.dmg` | 169,143,662 | `046f2559535a8001c8f46b98c995cac2f98dff43d10957eec30033fa17228961` |
| `arm64/markdown-core-mac-arm64-1.1.0.zip` | 163,797,465 | `9396b90efe32dfbd41c72d6181e0ab8f1bfb7cd84aa93468b8dfabf6ddcb916c` |
| `x64/markdown-core-mac-x64-1.1.0.dmg`     | 175,213,240 | `928e8db941857cb0d7e8ba754e2ee12e485985b689ace0128581a03e997ece4c` |
| `x64/markdown-core-mac-x64-1.1.0.zip`     | 169,904,825 | `c7566a83e73fd865bd6a3c52de2d90e84a86d7ef072a5c75b4fb83f9294b64de` |

The downloads came from [ARM64 run 51301196131](https://github.com/rsehenth/markdown-core/actions/runs/51301196131) and [x64 run 51304819833](https://github.com/rsehenth/markdown-core/actions/runs/51304819833), ahead of their 2027-01-06 expiry. These are historical Stage 10B packages and have no Stage 10C changes.

## Validation and platform qualification

- The compatibility harness used the unmodified manifest verifier, GitHub discovery client and staging code from `v1.0.0` (`407505b1`). These updater sources match the published candidate's source commit `1b53d9ca`. The current and legacy preparation scripts generated byte-identical Windows metadata from the same inputs. The 1.0.0 client selected and verified each of the three Windows x64 synthetic 1.1.0 files from a release fixture carrying all platform manifests. The legacy release CLI accepted their signature and digests. Both verifiers accepted the published 1.0.0 manifest and detached proof with the production public SPKI. A production 1.1.0 upgrade remains pending. The local harness is `dist/stage-10c/compatibility/check.ts`.
- The release CLI `prepare` and `verify` passed for all three platforms using one ephemeral P-256 key and nine inert fixtures. The legacy parser rejected the platform-specific schema 2 manifests.
- Typecheck and changed-file ESLint passed on Windows with Node 24.24.0 and pnpm 10.33.4. The `secure-updates`, `locale-validation` and `startup-close-coordinator` Vitest specs passed (114 tests). They cover package detection and matching, invalid manifests and signatures, equal or older versions, signed/published size mismatches, altered and interrupted downloads, safe-close and manual handoff, and unchanged fixture preferences.
- `pnpm run build:unpack` passed on Windows with Vite warnings about large chunks and existing CodeMirror imports. Both `updates-settings` Playwright cases passed with isolated profiles. The PT-BR case exposed damaged accents in the new locale strings on its first run. It passed after encoding was corrected and the locales regenerated. The smoke exercised offline editing and the disabled update state, the PT-BR Linux download fixture, and the EN-US Windows verified-install action. Native package installation remains pending.

### Closure checks

- `pnpm run minify-locales` validated 1,035 shared keys in all 14 catalogs. The localized DEB Playwright case passed against the existing Windows Electron build using a Linux update-state fixture. It checked the instruction to quit, Cancel preserving the open edit and original file, and Save persisting the modified document before the app exited. The fixture did not install a native Linux package.
- The public 1.0.0 compatibility harness passed again with temporary test keys and the legacy verifier. The macOS production gate test passed with automatic checks opted in and explicit IPC actions. It observed no network request or staged package.
- Typecheck and ESLint on the changed test and catalogs passed.

| Platform    | Evidence                                                                                                                                                              | Pending for the definitive candidate                                                                                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows x64 | Public 1.0.0 verifier interoperability with synthetic 1.1.0 inputs; targeted Windows updater tests                                                                    | Upgrade an isolated 1.0.0 installation with approved candidate metadata and packages. Qualify manual portable and ZIP replacements.                               |
| Linux x64   | Stage 10A AppImage and DEB approval on WSL Ubuntu 26.04 with WSLg; Stage 10C synthetic update checks and a DEB guidance test with real document save and cancel       | Native update checks and installation on the definitive packages, with profile preservation checked end to end. No other Linux distribution has been homologated. |
| macOS ARM64 | Stage 10B runner builds and bundle checks; 18 E2E tests passed, two spec failures fixed afterwards. Stage 10C synthetic DMG/ZIP selection and production gate tested. | Real-Mac validation, the two corrected ARM64 E2E tests and Developer ID signing and notarization.                                                                 |
| macOS x64   | Stage 10B runner builds, bundle checks and 20 targeted E2E tests passed. Stage 10C synthetic DMG/ZIP selection and production gate tested.                            | Real-Mac validation, Developer ID signing and notarization.                                                                                                       |

Closure used the existing application bundle and targeted checks, with no package rebuild, production signing or publication. See the [release manual](../RELEASE-MANUAL.html) for the owner-controlled procedure.
