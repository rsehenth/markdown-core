# Stage 10D — Markdown Core 1.1.0 release candidate

**Awaiting owner homologation.** The follow-up records the final candidate, the two targeted corrections and the authorized macOS runner evidence. The original Stage 10D results below describe the preserved first candidate.

## First candidate source and build provenance

- **Build commit** `c31bd708a3a986c0fcb0592366c87730365ac233` on `release/1.1.0-sanitized`. Both first-candidate build environments used this snapshot. Its direct parent is public `main` and the target of `v1.0.0`, `407505b10c771598f23b24462ec7dcf649c8766a`. The original development commits through technically approved Stage 10C `68d21383` remain local.
- Reviewed the 19 development commits and the publication snapshot. Removed a private build path and an observation about a local profile from the historical documentation. Reviewed the 12 Stage 10A screenshots and the three README screenshots. They show test fixtures and public credits. Preserved the README banner, screenshots, upstream license and attribution.
- Both builds used Node.js 24.24.0, pnpm 10.33.4, Electron 45.8.2, Chromium 156.0.8078.159 and native ABI 150. The approved lockfile SHA-256 is `c996b1d0c696e804745f7cec86ff9d7a4f12f6a7955230b6a302957163b8f23e`. The AppImage patch SHA-256 is `6787b9c3fc3214d48851f7cdef38d003968462bdc04583923e86b154950b4c1b`.
- Windows used a short, clean worktree, a process-local Node runtime and the existing Windows release configuration for NSIS 3.12 (toolset 1.2.1) and 7-Zip 26.05. Linux built a fresh archive of the same commit on the WSL Ubuntu 26.04.1 ext4 filesystem. Both rebuilt `ced`, `keytar` and `native-keymap` and used `--publish never`. Vite printed chunk size and import warnings during the successful builds.

## Candidate packages

| Package                                    |       Bytes | SHA-256                                                            |
| ------------------------------------------ | ----------: | ------------------------------------------------------------------ |
| `markdown-core-win-x64-1.1.0-setup.exe`    | 153,981,181 | `0cda0c13da87c09ec0a95f1ba9284ed0dc0a18d767b708f78de6a491ffeb736a` |
| `markdown-core-win-x64-1.1.0-portable.exe` | 131,980,281 | `63f854ab227796aff34690a4f46f232d9f00791773b4421e9284458380d94075` |
| `markdown-core-win-x64-1.1.0.zip`          | 193,654,354 | `07e0bae54631c8550fd213eb1de6cad4fbfd1426826bfe3d946b9d70c5356283` |
| `markdown-core-linux-x64-1.1.0.AppImage`   | 164,497,820 | `35eba8a71def15001718e4c4cb3d3f5ecade6b09d17d0b36e3e4ded3f3a53662` |
| `markdown-core-linux-x64-1.1.0.deb`        | 138,443,140 | `568b495c6883287370bc726cb3ea560f6b85dedfe3690650b3042c3099f240b1` |

The local handoff contains the five packages, unsigned manifests and plain-text notes in `dist/stage-10d/release/`. `SHA256SUMS.txt` and both platform runtime inventories sit beside that directory. The macOS Stage 10B files stay with the historical evidence.

## Package integrity and security

- Windows installer, portable and ZIP extraction matched all 113 common payload files byte for byte. The setup and portable packages use x86 NSIS stubs with the x64 application payload and carry the verified elevation helper. The stubs and the application executable ship without Authenticode. Linux AppImage and DEB contain the same x64 Electron executable, ASAR and unpacked native payload as each other and the build used for packaging.
- Windows validated the embedded PE ASAR header digest and 18,941 ASAR file and block hashes. Linux independently validated 18,933 ASAR file and block hashes. Electron supports runtime embedded ASAR validation on Windows and macOS. Linux carries the configured fuse and was checked offline. Both packages require ASAR loading and disable RunAsNode, Node option environment variables and Node inspector arguments. See [Electron ASAR integrity](https://www.electronjs.org/docs/latest/tutorial/asar-integrity).
- All packaged native modules loaded against the matching development Electron. The packaged ripgrep and native payloads have the expected x64 architecture. Both bundled main entry points contain the approved SPKI with SHA-256 `e87b5a31359e7ff11950aa95f4a962cfda44250a47ec1386815606e10ea73059`.
- Both archives list 433 package metadata entries. The delivered inventories include package paths, versions and license fields. The upstream and Markdown Core licenses, third-party notices and Electron and Chromium license files are present. `pnpm run validate-licenses` passed. The previously reported `electron-updater` notice is stale. The dependency is absent from both runtime inventories.
- The changed source and package scans checked for credential patterns, private paths, temporary payload files and development artifacts. The approved public SPKI is a public verification key. No new key pair or production signature was created.
- The patched AppImage starts its renderer with the sandbox enabled on WSLg. An isolated test with user namespaces unavailable exited with status 1 and displayed the sandbox requirement. Linux desktop entries omit `--no-sandbox`. Linux system security policies stayed in place.

### Advisory review

The production workspace audit reported zero critical, two high and seven moderate findings. The full workspace audit reported zero critical, 13 high, 33 moderate and two low. Both commands returned their findings exit status. Reviewed the results against the actual Windows and Linux inventories. Recent [Electron advisory](https://github.com/electron/electron/security/advisories) ranges for the 45 series end below the packaged 45.8.2 baseline.

| Packaged finding                                                                                                                                                          | Assessment                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `es-toolkit` 1.47.1, [GHSA-mc5p-3gj7-h877](https://github.com/advisories/GHSA-mc5p-3gj7-h877)                                                                             | The affected `compat.template` is outside the Mermaid renderer import path reviewed in Stage 10B. The candidate preserves that source and lockfile.                                                                                                                                                  |
| `minimatch` 10.2.6, [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | The desktop file watcher reads patterns from local preferences and uses the default optimization level of 1. The amplification advisory applies at level 2 and above. The watcher does not call `minimatch.escape()`.                                                                                |
| `semver` 7.8.5, [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6)                                                                                  | **Finding in the first candidate.** Vega-Embed passes a range derived from a document-controlled Vega `$schema` to `semver.satisfies`. Static review found no length check at this boundary. The approved lockfile still carries the affected version. The follow-up below records the targeted fix. |

The other audit entries either miss the versions in the runtime inventories or apply to website, packaging or development tooling. macOS package contents and runtime checks for this candidate remain pending. Stage 10B documents the historical macOS build-only `plist` finding.

## Package qualification

| Area                           | Evidence and limits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows x64 ZIP                | The packaged app opened a fixture document behind the Welcome Board, saved a theme preference, selected the ZIP update target and returned current against the public 1.0.0 release. Cancel preserved the unsaved edit. Native Save wrote the document in the diagnostic runs. One run recorded a closed editor and durable session while the process still exceeded the harness timeout. Another run recorded a running session after Save. The follow-up below records the cause and the final ZIP result.                           |
| Windows x64 setup and portable | Extracted and checked the definitive payload. Setup installation, reinstallation, upgrade from 1.0.0 and manual portable replacement await owner testing. The installer was left available for manual homologation.                                                                                                                                                                                                                                                                                                                    |
| Linux x64 AppImage             | WSLg ran the final AppImage using its extract-and-run mode. A seeded previous-version profile displayed What's New over the opened document, preserved preferences and selected the AppImage update target. The current/no-download path and sandboxed renderer passed.                                                                                                                                                                                                                                                                |
| Linux x64 DEB                  | Installed, reinstalled and removed via `dpkg` in a disposable WSL user namespace. The packaged app opened a `file://` fixture behind the guide, persisted a theme change, selected the DEB update target and returned current against the public release. Cancel kept edits in the open window. Save persisted them and the process exited. Reinstallation changed the marker and showed the guide with preferences and document preserved. AppArmor activation and host-wide package integration remain outside the isolated install. |
| Workspace                      | Typecheck, license validation, targeted package checks and documentation checks. The historical full suites and benchmarks were left to prior qualification.                                                                                                                                                                                                                                                                                                                                                                           |

Linux qualification covers WSL Ubuntu 26.04.1 with WSLg only. Windows 10, Windows on ARM, physical Linux systems and other Linux distributions remain unqualified.

## Update metadata and backward compatibility

| Canonical manifest                | Schema | Bytes | SHA-256                                                            |
| --------------------------------- | -----: | ----: | ------------------------------------------------------------------ |
| `markdown-core-update.json`       |      1 | 1,035 | `49f92279de3e6979b5fc537d7c41ee9ce58b9aa18c0dea179fd49f742c247623` |
| `markdown-core-update-linux.json` |      2 |   866 | `232768a9f3c6f84b36f083009f4872047077381470eaaba1736a055e2789786d` |

The current CLI and the unmodified public 1.0.0 CLI generated byte-identical Windows JSON from the definitive artifacts and the same notes. The public 1.0.0 parser accepted the Windows JSON and its artifact verifier matched all three sizes and hashes. The current Linux parser matched both definitive Linux files. Both production verifiers accepted the published 1.0.0 metadata and signature. A controlled transfer using the public signed offer rejected an incomplete download and removed its staged file. The running candidates refused to offer the older public release.

Production verification of a 1.1.0 offer and download remains pending the signature step. After the owner approves the artifacts, the existing local custody procedure produces `markdown-core-update.json.sig` and `markdown-core-update-linux.json.sig` over these exact JSON bytes. See the [release manual](../RELEASE-MANUAL.html).

## macOS experimental

Rechecked the sizes and hashes of the four preserved Stage 10B files against their [recorded inventory](ETAPA-10B.md#distribution). The existing workflow can build refreshed Apple Silicon and Intel packages from the reviewed release branch. The local Playwright test listing resolved exactly the two pending ARM64 tests. The owner authorized the follow-up run described below. The refreshed bundles, real-Mac checks, Developer ID signing and Apple notarization remain pending. Keep macOS artifacts outside the stable distribution and leave the production updater disabled. Runner availability does not gate Windows and Linux qualification.

The public `main`, `v1.0.0` and the Windows 1.0.0 release were preserved during the first candidate qualification.

## Follow-up qualification

The final build commit is `c3cf54da7a92654bbd8e00fd6eac7c41ec167331` on `release/1.1.0-sanitized`. Windows and Linux used fresh build directories and a frozen install with Node.js 24.24.0, pnpm 10.33.4 and Electron 45.8.2. The final lockfile SHA-256 is `afbf4db886f67d7aa52015008ba0b7bd2d8880d840a9cf038df293e726584923`. The AppImage patch is identical to the first candidate. The first candidate remains in `dist/stage-10d/release/` and the final candidate goes in `dist/stage-10d/final/release/`.

### Windows shutdown

The first ZIP reproduced a genuine storage failure with native dialog controls. Save persisted the document but the session sometimes stayed open. One reproduction logged an `EPERM` error from the atomic replacement of `application-state.json`. Additional attempts failed at the final checkpoint. The earlier harness also had unreliable native dialog selection and repeatedly read the session file while the app wrote it, which could increase contention. Qualification used the exact native buttons, waited for dialog dismissal, observed the editor and process independently, and checked the durable session after exit.

Session and recovery metadata now use the existing bounded atomic write retry. The retry preserves the original file options and the close coordinator still requires a durable checkpoint before closing windows. A regression test reproduced the transient rename failure before this change and passed after it. Persistent storage errors still keep the session open with the document protected.

### Vega-Embed dependency

A document's Vega-Lite `$schema` reaches the affected `semver.satisfies` range parser via Vega-Embed. The workspace override pins only `vega-embed@7.3.0>semver` to the compatible patch release `7.8.6`. The frozen lockfile diff changes that single dependency edge. Other callers still resolve their previous versions. See [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6).

### Targeted results

- Windows ZIP with native dialogs passed Save, Cancel followed by Save, and Cancel followed by Don't Save. Cancel preserved the live edit and left the disk bytes unchanged. Save committed the edit. Don't Save preserved the original file. Both accepted close choices ended the process with exit code 0 and a closed session.
- Three focused Playwright cases passed on Windows and three passed on WSLg. Their dialog responses were controlled by the test. An auxiliary WSLg keyboard probe could not isolate the native Cancel action. Native dialog results for the final build are scoped to the Windows ZIP.
- Fifty-nine relevant unit cases passed across the initial run and the corrected regression retest. Typecheck and targeted ESLint passed. The storage regression test exercises an actual application state write through a mocked transient rename failure.
- An ordinary Vega-Lite v6 document rendered two bars in the final Windows ZIP and Linux AppImage. Both packaged dependency inventories show semver 7.8.6 below Vega-Embed and preserve 7.8.5 for the other consumers. The AppImage and DEB contain identical Electron, ASAR and unpacked native payloads.

### Final packages

| File                                       |       Bytes | SHA-256                                                            |
| ------------------------------------------ | ----------: | ------------------------------------------------------------------ |
| `markdown-core-linux-x64-1.1.0.AppImage`   | 164,457,531 | `9f047708ae5ef1b84276723fe8f78f5b41af568f46837a8b64592036d5aa620d` |
| `markdown-core-linux-x64-1.1.0.deb`        | 138,457,084 | `a592cb868a267c61d5e688e101fdeac31e1c395127fe9f14c09a587964e676f6` |
| `markdown-core-update.json`                |       1,035 | `215398bce4832cfdecf1e8ad1abc7707eb1db68fd07af86f4d8fc5dfe6aa6616` |
| `markdown-core-update-linux.json`          |         866 | `d1d3ab7236794fec7932c8df971a8b8fafcc495e7befa4481080ec85e4773724` |
| `markdown-core-win-x64-1.1.0.zip`          | 193,679,095 | `86200d8e4f18017dbabc0e4193fe0d9e3a9aaab5d516d423ea4c6252246a867d` |
| `markdown-core-win-x64-1.1.0-portable.exe` | 131,978,838 | `71034b613adaf16bab95fda6f54bf3e778730d0e8280b1a29867f379567e9314` |
| `markdown-core-win-x64-1.1.0-setup.exe`    | 153,954,764 | `9a18cc8972041ef316340dac1f65c88e59063a595537042ef48b39f5a301942b` |

Both final manifests are unsigned. The public 1.0.0 CLI generated the exact Windows bytes independently. Its parser and digest checks accepted the new Windows packages. The current parser and digest checks accepted both new Linux packages. The final archives passed fresh ASAR integrity, SPKI, fuse and payload checks. The Windows package payloads match across all three distributions, with the expected installer helpers. The first five package bytes still match their original manifests.

The final Windows installer is available for manual homologation. Native NSIS installation, reinstallation and a signed 1.0.0-to-1.1.0 update remain pending.

### Experimental macOS rerun

The three release commits were reviewed for private paths, credential markers, commit metadata and changed assets before the single authorized push. The GitHub workflow used the same build commit. Both the Apple Silicon and Intel jobs passed bundle and package checks and opened a fixture from the packaged app. The ARM64 job also passed both pending E2E cases, independent theme switching and the two About presentations (2 passed in 9.8 seconds). See the [authorized workflow run](https://github.com/rsehenth/markdown-core/actions/runs/51330123635).

The four downloads in `dist/stage-10d/final/macos-experimental/` match the runner-provided digests. The Stage 10B downloads remain historical evidence.

| Experimental package                |       Bytes | SHA-256                                                            |
| ----------------------------------- | ----------: | ------------------------------------------------------------------ |
| `markdown-core-mac-arm64-1.1.0.dmg` | 169,130,790 | `95b941884e620d9134b83532f98e3af997091d4873535a98568551a57d2c5949` |
| `markdown-core-mac-arm64-1.1.0.zip` | 163,831,514 | `c4b70a1309b6600bf3b806e1b90e99cc7a0d1e2df341b95e21fb07f77f372c4b` |
| `markdown-core-mac-x64-1.1.0.dmg`   | 175,264,525 | `446044e5ef2dcd8f195a3ac05a850b9a50bafacd3bd74531b97871b348cd3577` |
| `markdown-core-mac-x64-1.1.0.zip`   | 169,938,854 | `828ff1b76c0812e828d0f8fb1d193279c8948c5990d734bb6b53f18ffc55e912` |

macOS remains experimental and its production updater is disabled. Real-Mac qualification, Developer ID signing and Apple notarization are outside the runner evidence.
