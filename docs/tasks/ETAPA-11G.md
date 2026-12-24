# Stage 11G — Final Release Qualification

## Source and scope

- Markdown Core 1.2.0, Editor Experience Edition. Stage 11F closed with owner authorization to begin Stage 11G.
- `dev/1.2.0` advanced from `427e9b9c` to `b1d35fd0` by fast-forward. Its ancestry retains Stages 11A through 11F. The release branch is based on public 1.1.0 (`9b155507`).
- The shared package build commit is `95c2d88247282254c6305f5d612fc4117c9d87a4`. The release branch carries screenshots and completed evidence in a documentation follow-up.
- Review covers the newly reachable commits and changed blobs above the published base, with checks for private paths, credential markers, commit identities and screenshot metadata. The development history remains on its local branch.
- Windows x64 is the functional test platform. Linux x64 is in scope for builds and package inspection. The 1.1.0 WSLg results remain the latest Linux functional evidence. macOS remains experimental, with production update offers disabled.
- Node.js 24.24.0 and pnpm 10.33.4 are used for qualification. The lockfile pins Electron 45.8.2 and the existing native module and packaging inputs.

## Qualification coverage

[11A](ETAPA-11A.md) and [11B](ETAPA-11B.md) cover tabs, breadcrumb, layouts, logical line numbers and visual guides. [11C](ETAPA-11C.md) and [11D](ETAPA-11D.md) cover formatting, presets and focus reading. [11E](ETAPA-11E.md) and [11F](ETAPA-11F.md) cover anchored navigation, bookmarks and log analysis.

The Windows qualification targets the combined behavior of these tools, including relaunch, preference persistence, window layouts, session recovery and unsaved documents. Fixtures and profiles are disposable, and clipboard-dependent assertions use the existing test doubles.

The Welcome Board introduces the 1.2.0 features in all 14 interface languages. NSIS and DEB use installation markers for reinstallation. Portable, ZIP and AppImage use the first-run and version-change rules. The bundled English demonstration is created with exclusive file creation. Reopening it through the board provides a fresh untitled copy.

| Windows check | Result |
| --- | --- |
| Targeted Vitest | 179 passed in 13 specs across editor state, reading, navigation, logs, session recovery, Welcome Board, renderer security and update verification. |
| Targeted Playwright | 12 passed after inspection with `--list`: tabs and layouts, technical reading, formatting, presets and focus, smart navigation, two log cases, two multi-window recovery cases and three Welcome Board cases. |
| Type and locale checks | Typecheck and targeted ESLint passed. Locale validation found 1,141 keys in all 14 locales. |
| Screenshots | Windows test captures show the Technical reading preset and formatting panel, dark Log Analysis, and the 1.2.0 What's New step. The captures use fictitious documents on a disposable drive mapping. |
| Packaged smoke checks | The extracted ZIP opened the new demonstration on a fresh profile and preserved a pre-existing, user-edited `Welcome.md` byte for byte. The portable EXE opened a fictitious document under the Welcome Board and preserved the document on disk. |

The bundle builds emitted CSS selector compatibility, chunk-size and dynamic-import warnings. Prior stages cover the broader feature matrices. The open validation issues listed in the roadmap remain outside this qualification.

## Dependency and updater review

The workspace production audit reported zero critical findings, two high findings and eight moderate findings. The advisory ranges are reviewed against actual app call sites and packaging:

| Dependency | Result |
| --- | --- |
| `parse5` | High advisory [GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84) comes from the website's HTML parser. The website is outside desktop distribution. |
| `es-toolkit` | High advisory [GHSA-mc5p-3gj7-h877](https://github.com/advisories/GHSA-mc5p-3gj7-h877) names `compat/template`. Mermaid's runtime imports use `clone`, `isEmpty`, `memoize` and `merge`. The audit found no call to the affected API in the desktop rendering path. |
| `minimatch` | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) concern glob patterns and escaping. The desktop matches local sidebar exclusion preferences and does not call `minimatch.escape()`. Deliberately costly patterns in local settings remain a denial-of-service risk. |
| `axios` | [GHSA-26pv-57r2-4g6r](https://github.com/advisories/GHSA-26pv-57r2-4g6r) requires a slash-only base URL with `allowAbsoluteUrls: false`. The desktop instance sets neither option. |
| `semver`, `terser` | The reported `semver` path is under the Electron downloader. ASAR includes 7.8.5 for that downloader, native prebuild tooling and `conf` behind `electron-store`. The desktop store configures no migrations, and Vega-Embed uses patched 7.8.6. Terser is absent from the inspected ASAR. |
| `next` | Three moderate advisories apply to the website, outside desktop distribution. |

Review date is 2026-12-24. Package changes are deferred given the runtime reachability and local-input boundaries above. Reassess when updating the affected dependencies or expanding their app call sites.

The Windows manifest uses schema 1 for three x64 distributions. The Linux manifest uses schema 2 for AppImage and DEB. The release uses the existing production public key and the existing ECDSA P-256/SHA-256 verifier.

## Package inspection

- The Windows build used Electron Builder 26.18.1 and the native NSIS 3.12 compiler from the locked toolset. The toolset's batch wrapper failed to parse an argument during uninstaller compilation. The native compiler built both EXE targets from the same unpacked bundle using a local toolset override. The project packaging configuration was unchanged.
- Extraction verified 113 matching files across Windows NSIS, portable and ZIP. The installer and portable packages have an additional elevation helper. The Windows EXEs are unsigned.
- The Linux build took place on WSL Ubuntu, with no app launches or package installation. AppImage and DEB contain the same x64 executable, ASAR and unpacked modules. The DEB contains the installation marker script and its AppArmor profile. Both desktop entries declare the Markdown, text and log MIME types and omit `--no-sandbox`.
- The two platforms' ASAR archives each passed SHA-256 verification for 18,946 packed members and their block digests. The package inspection checked the 1.2.0 metadata, embedded public SPKI, renderer CSP and five configured Electron fuses. The Windows executable additionally carries the matching ASAR header digest in its PE resources. See the [Electron ASAR integrity documentation](https://www.electronjs.org/docs/latest/tutorial/asar-integrity).
- The Windows implementations from the published 1.0.0 and 1.1.0 tags each reproduced the unsigned schema 1 manifest byte for byte and verified all three package sizes and digests. The 1.1.0 and 1.2.0 Linux parsers agreed on the schema 2 manifest, and the current verifier validated both Linux artifact sizes and digests.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `markdown-core-win-x64-1.2.0-setup.exe` | 154,006,159 | `0a3294233d2ec23d46971a298bdf7263a2b5851ab0a5d23a14dced6ffdb26730` |
| `markdown-core-win-x64-1.2.0-portable.exe` | 134,840,207 | `7dc7d3fdcbca86381e246e2b0d1a0455094466c8e96b4982abeae7cbee5a9622` |
| `markdown-core-win-x64-1.2.0.zip` | 193,736,733 | `0edd0aa9bdfe4ae617aa7470f330224aeafdfec8828440aa993e95b53021abea` |
| `markdown-core-linux-x64-1.2.0.AppImage` | 164,514,835 | `f4826d304c807db76c47aaa4d2656dbe8d581fd4e126f4251c02a634f97e5637` |
| `markdown-core-linux-x64-1.2.0.deb` | 138,522,116 | `40800f6de755455f6988af406cbdef76e5a63f00010b2a88bc359e70142cfaa9` |
| `markdown-core-update.json` | 1,334 | `81a6e83d35a78a902d4e4ee819cb4fe21d8117cf0521e7148d91efce8c42f79e` |
| `markdown-core-update-linux.json` | 1,165 | `182d00ea0445499c2effb24234cbcfaae3506a18c69f5ba1d3b3ea2656a63b83` |

## Owner homologation

The local handoff under `dist/stage-11g/release/` contains the five packages, the two manifests with their detached signatures, release notes, source revision and a SHA-256 inventory. The owner reported that manual homologation passed; results for individual installer, reinstall and upgrade scenarios were not recorded. Approval and signing are recorded below. Live update delivery requires publication approval. See the [release manual](../RELEASE-MANUAL.html).

### Approval and signing preparation

On December 24, 2026 the owner reported that the 1.2.0 candidate passed manual homologation and authorized preparation and validation of the production manifest signatures. Push, changes to the public `main`, tagging and publication remain unauthorized.

Before signing, the five packages and two unsigned manifests matched the SHA-256 values in the table above. The signer approved for 1.1.0 matched its recorded component digests. With a dummy custody file and a disposable copy of the handoff, it accepted both 1.2.0 manifests and reached the passphrase prompt, where it was stopped. No signature was produced by that check.

### Production signing and verification

The owner ran the signing script locally on December 24, 2026 and entered the passphrase once for each manifest. The private key stayed in the owner's custody and was not read by the agent. The release CLI verified both detached signatures with the approved public key, DER SPKI SHA-256 `e87b5a31359e7ff11950aa95f4a962cfda44250a47ec1386815606e10ea73059`, and checked all five package sizes and digests. A second `verify` run for each platform passed. The five packages and two manifests are byte for byte unchanged.

| Signature | Bytes | SHA-256 |
| --- | ---: | --- |
| `markdown-core-update.json.sig` | 64 | `b333b2e2f3605e76e62e252b53016d56eeafeac49acd106512fd5711e132906e` |
| `markdown-core-update-linux.json.sig` | 64 | `43d5046d02f2c776e730072074cc54b6db667da7d055c44729c9163bb02a53e2` |

The updater source from the public `v1.0.0` and `v1.1.0` tags ran under Node.js 24.24.0 against a simulated release list serving the local signed files, with no network access:

- Windows 1.0.0 and 1.1.0 each offered the 1.2.0 NSIS, portable and ZIP packages, verified the three sizes and digests, and rejected an altered manifest.
- The 1.1.0 updater, given Linux x64 AppImage and DEB targets on Windows, offered the matching 1.2.0 package and verified its digest.

These checks cover offer discovery, signature and digest verification. The published binaries were not launched, and no update was downloaded, installed or delivered through the public channel. After signing, `SHA256SUMS.txt` in the handoff was extended from the five packages to also list the two manifests and the two signatures.

## Publication

The owner authorized the push, tag and draft, and then publication, on December 24, 2026. Markdown Core 1.2.0 was published as the Latest release at 19:08:38 UTC: [release notes and downloads](https://github.com/rsehenth/markdown-core/releases/tag/v1.2.0).

- `main` advanced by fast-forward from `9b155507` to `bec96e67`, and the [license check](https://github.com/rsehenth/markdown-core/actions/runs/51649570443) passed. The annotated tag `v1.2.0` points to `bec96e67`. The packages were built from `95c2d882`; only documentation and README screenshots differ.
- The release has nine attachments: five packages, two manifests and two signatures. All nine were downloaded from their public URLs without authentication and matched the approved SHA-256 values. Both manifest signatures verified against the approved public key.
- Through the public channel, the 1.0.0 and 1.1.0 updater source offered the 1.2.0 Windows NSIS, portable and ZIP packages. The 1.1.0 updater, given Linux AppImage and DEB targets on Windows, offered the matching package. The 1.2.0 updater reported that 1.2.0 is current.
- The 1.1.0 release remains available with its nine attachments.

These checks ran the updater source under Node.js. No published binary was launched, and no update was downloaded by the application or installed. A real upgrade on a disposable profile remains unverified, as do the other limitations recorded above.

## Manual upgrade homologation

The owner upgraded their own installation manually from 1.1.0 to 1.2.0 on December 24, 2026 and homologated the result. They reported that the application had shown no update notice. This homologation covers the manual upgrade, not an upgrade performed by the updater.

## Updater check after publication

Automatic update checks are off by default and were off in the owner's profile, which was only read. A disposable copy of the published 1.1.0 ZIP, with an empty profile, automatic checks on and the NSIS marker added to select the installer package, ran against the public channel:

- About a minute after launch it found 1.2.0 and verified the manifest signature.
- **No notification appeared.** The result is shown only in Preferences → Updates.
- After the download button was pressed, the 1.2.0 setup was downloaded and passed size and SHA-256 verification.

The install step was not run: the NSIS installer is per machine and would have replaced the owner's installation. An upgrade installed by the updater therefore remains unverified on a disposable system.
