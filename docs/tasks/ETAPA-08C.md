# Stage 08C — Final Windows release qualification

**Target:** Markdown Core 1.0.0 stable, Windows x64.

**Production decision: awaiting owner qualification.** A replacement candidate was built after the association-status corrections. Its manifest signature and artifact digests have been verified after the owner-controlled local signing step. The owner waived additional VM testing; unexecuted scenarios are not approved. Windows 10 compatibility remains unverified.

**Superseded:** the definitive 1.0.0 candidate is the one recorded in the [Stage 08D report](ETAPA-08D.md#definitive-100-candidate). The results below are historical.

## Replacement candidate - 2026-12-22

The owner authorized the targeted association corrections and About attribution, requested a replacement 1.0.0 candidate, and waived additional virtual-machine qualification. Source commit `e572890b5a85aac2c935d3df19e30ad938094f7c` changes the unnamed registry value parser to rely on the `/ve` result rather than a localized label. Association status uses the Windows HKCR merged class view, while installation selections fall back from HKCU to HKLM. UserChoice remains read-only and registration is distinguished from the selected default. The About page identifies Lucas Sehnem and links to the developer's GitHub profile and the repository; upstream credits remain present.

Targeted registry tests passed (5 tests), locale validation passed (76 tests), typecheck passed, and scoped ESLint reported no errors and two existing non-null assertion warnings. An attempted locale spec name did not exist; the actual locale-validation spec was then run. The bundle and Windows packaging completed with Node.js 24.15.0 and the locked pnpm and builder versions. Inspection of the packaged ASAR found the developer attribution, HKCR implementation, and native module; the installer reports Authenticode NotSigned as intended. No new VM was started; the previous Windows 11 observations below apply only to the earlier candidate. Windows 10 was not qualified.

| Candidate artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `markdown-core-win-x64-1.0.0-setup.exe` | 153,951,885 | `92c93f17a5e264ae235a8037fd6d08830c58d96fa28dc5b6c98c6a74ac7db81e` |
| `markdown-core-win-x64-1.0.0-portable.exe` | 131,964,773 | `50a7d0c963a7f8fa6900480e46e18ea2638db418c21b8cf898b79fe96897e8c6` |
| `markdown-core-win-x64-1.0.0.zip` | 193,621,532 | `0ef1fd6923aa758ada8a7cdce8b6e51b0595726335467196fee45b9d5b48b47b` |
| `markdown-core-update.json` | 950 | `f89c738a93c7bfac5affa5fc9937f0c2a38e6a1cf38234c85d0fc5fac0981424` |
| `markdown-core-update.json.sig` | 64 | `eb0d3e82585c9b8b5220d61ea1dc167065cfb6273a48f7726b6fc8f4ba6f28af` |

The replacement candidate?s packaged public SPKI fingerprint matches the approved `e87b5a31359e7ff11950aa95f4a962cfda44250a47ec1386815606e10ea73059`. The owner signed the new manifest in the local console. The release verifier accepted the detached signature and independently checked all three artifact sizes and SHA-256 digests. The ZIP integrity check passed. Previously unexecuted update, portable replacement, default-app preservation, themes and other guest scenarios remain unverified. The owner must manually qualify the installer and authorize Stage 09 separately.

## Historical VirtualBox qualification of the previous candidate - 2026-12-22

The staged installer, portable EXE, ZIP and manifest were rehashed and match the definitive values below. The approved packaged public SPKI was independently decoded and its SHA-256 matches `e87b5a31359e7ff11950aa95f4a962cfda44250a47ec1386815606e10ea73059`. The detached signature was empty at initial inspection and was preserved separately before the owner-controlled signing retry. The owner completed signing locally. The release verifier subsequently accepted the 64-byte signature and rehashed all three artifacts against the manifest. The signature SHA-256 is `c2cb4170f385bbe80e10d6fee7092942fc8d8d0117587b7070e27aa88466d178`; the local verification receipt records 2026-12-22 18:05 UTC.

| Platform | Qualification result |
| --- | --- |
| Windows 11 | Windows 11 Home 26H2, build `26300.9457`, using a test profile. The candidate installer covered by the verified manifest completed a per-user installation and launched the app in Portuguese; the desktop shortcut appeared. The scope, destination and association pages were visible, with only `.md` selected initially. The installer page Select All, Deselect All and individual selection controls worked; an all-users installation in a custom directory completed with `.md` and `.markdown` selected and reopened the preserved English-language profile. The update screen showed automatic checks off by default; a manual check on the isolated network reported that GitHub could not be reached. The automatic-check toggle was turned on and back off. Download and upgrade flows remain unverified. The per-user uninstaller defaulted to retaining settings; after completion the program executable and desktop shortcut were absent, the test document and preferences file remained, and the Markdown Core OpenWith values for `.md` and `.markdown` were absent. The all-users uninstaller completed after explicitly selecting settings removal: the guest check found the application executable and user profile absent, the synthetic document intact, and the HKLM capabilities association key absent. Full registry and default-app preservation coverage remain pending. English and Portuguese interface settings were displayed and About showed `v1.0.0`. The installed app opened and edited a synthetic Markdown file; native Cancel, Save and Don't Save were exercised, and file contents were checked after Save and Don't Save. The portable EXE was copied from the read-only medium, its SHA-256 matched the definitive digest inside the guest, and it opened and saved the synthetic document with its side-by-side profile. The ZIP was extracted in the guest and opened and saved the same document with a separately created side-by-side profile. Preference persistence, registry non-interference, verified replacement and other formats remain pending. The guest stopped responding during further testing. The cause was undetermined. |
| Windows 10 | A Windows 10 guest reached a login error. No installer, portable, ZIP, or update test was performed. Windows 10 compatibility remains unqualified. |

The Windows 11 observations are partial and apply to the earlier candidate. Windows 10 has no completed qualification results. The historical host and laboratory results below do not substitute for these tests.

## Windows 11 finding: localized registry status

**Release blocker.** On Windows 11 Home 26H2 build `26300.9457` in Portuguese, a per-user installation with the default `.md` selection wrote `MarkdownCore.Document` under both `HKCU\Software\MarkdownCore\Capabilities\FileAssociations` and `HKCU\Software\Classes\.md\OpenWithProgids`. The corresponding ProgID open command also exists. Nevertheless, the application's File Associations preferences report `.md` as not registered. The guest's `reg query ... /ve` displays the unnamed value as `(padr?o)`, whereas `parseRegQueryValue` in `packages/desktop/src/main/fileAssociations/windowsRegistry.ts` recognizes only `(Default)`. This explains the observed false status on the Portuguese guest; impacts on other default-state reporting require further validation. The same discrepancy remained after switching the application to English. In settings, Select All selected 11 formats, Deselect All selected none, and individual `.md` and `.markdown` selections worked. Registering those two produced a success message while both still showed `Not registered`. The replacement candidate above contains the correction; it was not retested in a VM at the owner's direction.

An independent scope issue also affects all-users installation: the installer wrote `.md` and `.markdown` to HKLM and its ProgID points at the selected custom path, while the settings query reads only HKCU and reports the installed handlers as not registered. The user-selected `.txt` default was displayed as another app; full before/after default verification is still pending.

The guest also opened synthetic TXT, INI, CFG and CONF files. A Markdown file in a path with spaces and Unicode showed JavaScript highlighting and line numbers. After editing and saving, a guest byte check confirmed UTF-8 BOM, CRLF, no bare LF, and the edited content. A separate unlabeled JavaScript-like block rendered with syntax colours and line numbers in the portable app; its detected-language label was not verified. After editing that UTF-8 file, a guest byte check confirmed LF-only line endings, no BOM, and the edited content. Update handling and the remaining installer and distribution requirements remain unverified.

## Baseline and provenance

The definitive source candidate is local commit `68d14c6bcc921aa227e56bc1b3b47364c770f1f5`. The build used a clean detached checkout. Candidate staging excluded temporary paths and key files. A content scan of the staged source checked common credential and private-key markers before the commit.

The clean local `main` was `b79ddcd1ae1b4f2d5f1245c08c193a166500825e`, the owner-approved Stage 08B integration, 11 commits ahead of the local `origin/main` reference. The Stage 08C worktree was fast-forwarded from `cd8e7e6b`. A separate, freshly checked out build worktree used that exact commit plus the uncommitted Stage 08C source patch. The two worktrees produced the same patch SHA-256, `f3092d5e5426eb69e7686b57296831632e36262667fa6db983a238fe913dd47f`. [Architecture](../ARCHITECTURE.md) · [Roadmap](../../ROADMAP.md) · [Stage 08B](ETAPA-08B.md)

The root and desktop package versions are `1.0.0`. The desktop package supplies the version shown in About and the CLI and consumed by the update gate and packaging. MarkText `v0.24.0` remains credited as the upstream base. The package ships Markdown Core's MIT license, third-party notices, and the Electron and Chromium license files.

## Local artifacts

The earlier Windows x64 candidates were built from commit `68d14c6bcc921aa227e56bc1b3b47364c770f1f5` with publication disabled. Staging copies matched the SHA-256 of the final build outputs and were marked read-only.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `markdown-core-win-x64-1.0.0-setup.exe` | 153,951,981 | `bf3a06e0d5bde2cc2fcfae4d9dfb904c661db00493318bc6aee4ad3382cc71ac` |
| `markdown-core-win-x64-1.0.0-portable.exe` | 131,960,694 | `b7233c2987b8eab32f16f9ab49954acf294a86eb2db24ba7e14c7042358a8212` |
| `markdown-core-win-x64-1.0.0.zip` | 193,620,354 | `67de267efe31612955973037a2667361be3a3f71891c9681d47a3427aca375ca` |

Extraction and SHA-256 comparison matched 113 common payload files across all three distributions. The setup and portable distributions also contain the byte-identical elevation helper from the verified NSIS bundle. The ZIP entry-point command `--version` ran without starting the application session and reported Markdown Core `1.0.0`, Electron `45.8.2`, Chromium `156.0.8078.159` and Node.js `24.24.0`. Both outer EXEs and the extracted application EXE report the expected product identity and `NotSigned` Authenticode status. Windows may show SmartScreen warnings.

The final `app.asar` is 163,420,046 bytes with SHA-256 `c6d99fbef65ffab41373b990b8a3406161eb8b491e97cd58c503ffb473a81781`. Its header SHA-256, `37e09deb36dd7cd51fd7f862c0ea384a5f1963e78655c8b8001dbb78007e4fb4`, matches the record in `MarkdownCore.exe`. The executable SHA-256 is `7fb861b765154d5f6c9822f686001a084327121b122ff0fb0922479c23406271`. The verifier recomputed 18,939 file hashes, including 55 unpacked files, and inventoried 433 physical dependency records. It confirmed the expected fuse settings for embedded ASAR integrity, ASAR-only loading, RunAsNode, Node options and Node inspector arguments.

The packaged main bundle contains the approved P-256 SPKI. The file and content review checked private-key and credential markers, hidden configuration, caches, development files and website assets in the packaged payload. AWS identifier-shaped strings in the application executable matched the checksum-verified stock Electron executable at the same byte offsets. Markdown Core and MarkText attribution, third-party notices, and Electron and Chromium license files are present.

### Definitive update manifest

The 1,341-byte `markdown-core-update.json` binds the three staged 1.0.0 artifacts and has SHA-256 `66b220993865735bfc2b26b22a2275f79b04cdc1e277151bd169fd727807dbf4`. An authorized signature was produced over the exact manifest bytes. The release CLI checks the detached IEEE P1363 proof against the public SPKI extracted from the package and rehashes every artifact. A change to any artifact requires a new manifest and signature. [Local signing procedure](ETAPA-08B.md#local-artifact-preparation)

### Historical build measurements

An earlier unsigned manifest recorded the hashes and version `1.0.0` for three historical Windows x64 candidates built before the manifest-only policy change. The production manifest must be generated from the final, rebuilt artifacts after the approved SPKI is embedded. All Windows EXEs ship without Authenticode and may present SmartScreen warnings.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `markdown-core-win-x64-1.0.0-setup.exe` | 154,070,386 | `0807d0b47a63008f7853c610dbca4213d1557179dae2d8335b1b4acc6f871fd2` |
| `markdown-core-win-x64-1.0.0-portable.exe` | 132,115,231 | `8ba8e60a5a6582608e017827471a29cfe3e0beca4da6eb7b2051674b3e2eea6d` |
| `markdown-core-win-x64-1.0.0.zip` | 193,899,063 | `8c62366c1f0095849335c75467e04b0fa474e89db7da5e475016c97b6db0ecd6` |

Both standalone EXEs report Markdown Core `1.0.0` and Authenticode `NotSigned`. Extracting all three artifacts produced the same `MarkdownCore.exe` and `app.asar` as the verified application directory. The application EXE reports product version `1.0.0.0` in Windows and is unsigned. Its SHA-256 is `41b88029942a005166d47ed7c76751e13c117ac271adcd1c76b61756659bf401`. The ASAR SHA-256 is `cda136c6811db2491a5a10e08ad250894ae490c2e2402e683782791f1ad386f2`. The ASAR header SHA-256 recorded in the Windows executable is `d2bbe7569ebd7634f2a0c388fd0251164217622709ef28187b45ad9a5fdafa40`.

## Build and security gates

| Component | Baseline |
| --- | --- |
| Build host | Windows 11 Enterprise x64, build 26300 |
| Build tools | Node.js `24.24.0`, pnpm `10.33.4`, electron-builder `26.18.1` |
| Runtime | Electron `45.8.2`, Chromium `156.0.8078.159`, Node.js `24.24.0`, module ABI `150` |
| Windows compiler tools | Visual Studio Build Tools 2026, MSVC 14.51 with Spectre libraries, NSIS 3.12, 7-Zip 26.05 x64 |
| Historical candidate lockfile SHA-256 | `b0dca4266fc5a22a960d22e253e781f1892e7a48a1c052c473171c25448c0f5e` |

The filtered desktop and Muya build install used the frozen workspace lockfile, disabled implicit lifecycle scripts, and used a fresh local pnpm store. The explicit project postinstall downloaded the locked Electron runtime and rebuilt `ced`, `keytar` and `native-keymap` against the Electron headers. All three loaded in Electron `45.8.2`. The release packager used its standard exact-version Electron download and packaged the already rebuilt binaries. The unsigned build overlay set `win.signExecutable: false` and used the existing Windows x64 targets with `--publish never` and `publish: null`. [Node.js release and binary digests](https://nodejs.org/en/blog/release/v24.24.0) · [Electron runtime versions](https://releases.electronjs.org/release/v45.8.2)

On 2026-12-22, the owner approved the public DER SPKI with SHA-256 fingerprint `e87b5a31359e7ff11950aa95f4a962cfda44250a47ec1386815606e10ea73059`. The approved Base64 DER SPKI is embedded in `packages/desktop/src/main/updates/config.ts`. ECDSA P-256 with SHA-256 authenticates the exact manifest bytes, which bind SHA-256, size, version, platform and distribution type for each download. Both the signature and staged-file integrity checks must pass before the app presents an artifact as verified. The main process rechecks the artifact at handoff. [Signing and publication](ETAPA-08B.md#owner-controlled-signing-and-publication)

On Node.js `24.24.0`, the targeted updater regression matched the configured DER fingerprint, confirmed that Windows NSIS stable builds accept the public-key configuration, and rejected an otherwise valid synthetic manifest signed by a different P-256 key. Scoped ESLint passed. The workspace typecheck wrapper could not find the `tsc` shim, so the same Muya declaration build and desktop Vue typecheck ran successfully through the project-local compiler entry points. No production manifest was signed during this check.

The baseline compiler failed on the association page because its custom include could be loaded before the StdUtils plug-in directory. The page now expands after the plug-ins and languages are registered, and its functions are compiled only into the installer. Uninstall defaults to keeping settings. The settings-removal prompt runs only on a real uninstall.

The [Windows release configuration](../../packages/desktop/build/windows/release.yml) pins electron-builder's checksummed NSIS bundle `1.2.1` (makensis `3.12`) for the Windows temporary-directory fixes. The bundle's Windows batch entry point misparsed quoting in the locked builder's command line. Qualification used the supported `ELECTRON_BUILDER_NSIS_DIR` override, pointing at a staging copy of the verified bundle's `windows` directory plus the bundle's `elevate.exe` at that directory's root. This selects the same `Bin\makensis.exe` directly and leaves the pinned plug-ins available. [NSIS temporary-directory hardening](https://www.electron.build/docs/toolsets/) · [Electron-builder NSIS toolsets](https://github.com/electron-userland/electron-builder/issues/9312)

### Advisory review

The production audit returned 0 critical, 1 high and 8 moderate advisories. The full workspace audit returned 0 critical, 10 high, 27 moderate and 2 low. Both exited 1 for findings. The high production finding is website-only `parse5`. Other high results are in the website toolchain or `plist` on the builder's macOS packaging and signing path. The website parser and macOS packaging remain blocked on their own reviews. The Windows packaged inventory is used to confirm artifact scope. [Stage 07B advisory disposition](ETAPA-07B.md#distribution-reachability-and-disposition) · [Website parse5 advisory](https://github.com/advisories/GHSA-wp8c-jm64-5g84) · [macOS packaging dependency advisory](https://github.com/advisories/GHSA-rwwr-mcmf-whxp)

The definitive lockfile SHA-256 is `6ca4a33d5b5e1117cdfc82b75dfd846ada725de220d81cdf8ae649ab62033eda`. A fresh audit returned 0 critical, 1 high and 7 moderate production findings, and 0 critical, 10 high, 27 moderate and 2 low workspace findings. Both commands exited 1 for findings. No version flagged high or critical in that audit was present in the physical Windows inventory. The high paths are the website workspaces and the builder's macOS `plist` readers. The Windows build did not use either route. The direct dependency license check passed. The separate website and macOS restrictions still apply.

Electron's published 45.x fixes for the recent certificate and window-policy issues precede `45.8.2`. The protocol and macOS ASAR advisories were fixed in `45.1.0`. Chromium `156.0.8078.159` matches the December 17 Extended Stable security update, and the December Node.js 24.x security release is `24.24.0`. These checks cover the identified vendor advisories at qualification time. [Electron advisories](https://github.com/electron/electron/security/advisories) · [Chromium Extended Stable updates](https://chromereleases.googleblog.com/2026/12/extended-stable-update-for-desktop_01884818848.html) · [Node.js December security releases](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)

The locked builder defaults to 7za `24.09`, which predates published fixes for archive extraction. Final archive creation and verification use the builder vendor's `7zip@1.1.0` bundle (7-Zip `26.05` x64), selected through `ELECTRON_BUILDER_7ZIP_PATH`. The published SHA-256 for that archive is `032e591acc4c0eb3f2e1fc05ff3ec867e57f63369c74d13c0c73f973cae5fd6a`. The verified NSIS `1.2.1` archive SHA-256 is `56997fdefe25e7928a1a68b4583d08b240b66cf660234053b20131a74cc082f4`. Qualification used vendor inputs checked by digest and project-produced archives. [7-Zip builder bundle](https://github.com/electron-userland/electron-builder-binaries/releases/tag/7zip%401.1.0) · [Published builder checksum](https://github.com/electron-userland/electron-builder/blob/master/packages/app-builder-lib/src/toolsets/7zip.ts)

### Reproducing the Windows build

Check out `68d14c6bcc921aa227e56bc1b3b47364c770f1f5` in a fresh, short-path Windows x64 worktree. Select Node.js `24.24.0` in the process environment and use pnpm `10.33.4`. Set `ELECTRON_BUILDER_NSIS_DIR` and `ELECTRON_BUILDER_7ZIP_PATH` to the verified tools above. From the checkout root, run the following commands.

```powershell
pnpm install --frozen-lockfile --ignore-scripts --filter "markdown-core..." --filter markdown-core-monorepo
pnpm tsx scripts/postinstall.ts
pnpm run typecheck
pnpm run build:unpack
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
pnpm -C packages/desktop exec electron-builder --win --x64 --publish never --config build/windows/release.yml
```

The definitive build began with a frozen install in a fresh pnpm store. The explicit postinstall rebuilt `ced`, `keytar` and `native-keymap` against Electron `45.8.2`. All three modules loaded under the pinned Electron runtime. The clean worktree recreated the project-local compiler shims, and `pnpm run typecheck` passed without changing the machine-wide PATH. The first packaging inspection found upstream test fixtures and declaration source maps. The final commit narrows the package filters to exclude those files and keeps runtime paths such as `@iconify/utils/lib/emoji/test` and `vega-lite/src/spec`. The release wrappers were rebuilt from the fresh build with the corrected packaging filters. A second independent byte-for-byte reproducibility run was outside this qualification.

## Historical candidate validation

Test scope prioritized package integrity, sandbox and IPC boundaries, offline opening, encoding and save behavior, file associations, restart safety, update trust and the highest-use English and Brazilian Portuguese settings. The desktop E2E suite used synthetic documents and disposable application profiles. Hyper-V refused access and Windows Sandbox was unavailable. Validating the Windows installer and registry in an isolated operating-system environment remains pending.

| Check | Result |
| --- | --- |
| Desktop unit tests | 172 passed after the installer localization assertion passed on the final file. Covered Windows association defaults, synthetic release signatures and transfer failures, renderer security, encoding and BOM handling, lossless saves, locale keys, and close/session state. |
| Electron app E2E | 15 release-critical scenarios passed across offline documents, the update renderer, dirty close and reopen, second-instance activation with a spaced Unicode filename, and crash recovery. The first pass found a Windows batch-wrapper spawn error and a recovery harness that killed the Playwright launcher. The test helpers now launch the pinned executable and stop the app PID for the recovery case. The full folder and dirty-buffer restoration assertions passed. |
| Native dialogs | The ten dirty-close E2E cases exercised the application close/save flow with stubbed dialog answers. A separate attempt to invoke native Cancel and Save on a synthetic two-dirty-document window could not obtain the native controls through Windows UI Automation. Native button, Escape, title-bar close, and mixed-EOL confirmation verification remain pending in a guest VM. |
| Localization and visual review | General, File Associations, Updates, Privacy and Security, and About rendered in EN-US and PT-BR. About displayed `1.0.0` and the pinned runtime versions. Main-process window settings confirmed sandbox, context isolation, and disabled Node integration. The 14 inherited locale inventories passed. Installer rendering and native localized prompts require visual checks in a guest. |
| Source checks | Typecheck, scoped lint, license validation and the release bundle passed. Existing Vite, bundle-size and lint warnings are retained in the logs. |
| Packaged integrity | The Windows executable has RunAsNode, Node options, and Node inspector arguments disabled, and embedded ASAR validation and ASAR-only loading enabled. The PE integrity record matches the ASAR header SHA-256. The verifier checked 19,241 file digests, including 55 unpacked files. The physical inventory contains 444 package records, including nested versions. |
| Package contents | The qualification filters exclude app tests, source and duplicate static assets, plus the Muya workspace's tests, fixtures, docs and tooling configurations. The standard Electron extraction omits its sample ASAR. The ASAR fell from 169,614,713 to 164,812,588 bytes, retaining the localized runtime assets and attribution under resources. |
| ZIP runtime | The actual ZIP executable started with a disposable side-by-side profile. It opened Markdown with a local image without contacting the loopback image endpoint, opened plain text, and saved an edited INI with its UTF-8 BOM and CRLF preserved. Settings showed the expected versions and disabled update checks. |
| Standalone portable runtime | The final launcher ran without installation in a disposable side-by-side profile. It reported the portable update kind, displayed PT-BR Settings, and passed the same local image, text and INI checks. The running executable and ASAR matched the delivered ZIP payload. A read-only before/after check of five product-specific HKCU keys found the same presence state. After a normal exit, a manual swap to a distinct earlier unsigned build of `1.0.0` reopened the same profile and documents with the saved preferences and exact INI bytes. Guest-level registry monitoring and replacement with a verified signed newer download remain pending. |

- The installer offers an installation directory and scope, registers eleven optional formats, defaults to `.md` only and provides Select All and Deselect All. The association page and settings-removal prompt have EN-US and PT-BR text. The upgrade hooks skip the selection page and preserve preferences and registry entries. Windows retains control of the default application. Guest validation must cover clean installation, existing defaults, empty and custom selections, upgrade and uninstall. It must also check that Settings reports associations correctly for all-users installs, because NSIS writes through the selected shell context and Settings reads per-user registration.
- The portable launcher puts its profile alongside the EXE. The ZIP can use a `markdown-core-user-data` directory beside `MarkdownCore.exe` if it exists before launch, or a path passed via `--user-data-dir`. Without either, the ZIP uses the regular Markdown Core profile. Close all windows after saving, back up the documents and profile, and move the verified download out of staging. Replace the portable EXE in place. For ZIP, extract the complete new build into a fresh folder and keep the selected profile path. Leave the previous application files available for a manual rollback if needed.
- Signed synthetic offers and invalid signatures, modified bytes, interrupted transfers, offline results, and older or equal version filtering were covered by focused updater tests. Historical Windows verifier diagnostics belong to the superseded certificate policy. The renderer's ready/update action used an inert IPC fixture. End-to-end NSIS upgrade and portable verified-download validation remain pending.

## Manifest-only policy revision

The former certificate pin, executable trust check and third-party updater handoff have been removed. The installed app launches the verified setup EXE once with `--updated`, after confirmation, completion of the editor close transaction and a fresh file digest check. A failed spawn ends the attempt. The portable path reveals a verified file for manual use after a fresh digest check.

The targeted checks used synthetic fixtures and ephemeral in-memory test keys. The 14 secure-update unit tests, 76 locale checks, two Updates settings E2E cases with inert IPC, typecheck, scoped lint and unpacked build passed. CLI verification accepted inert unsigned artifacts of all three kinds with a valid test signature and rejected a missing or invalid proof, a wrong public-key fingerprint and changed artifact bytes. NSIS tests rejected a same-size staged mutation during document close and verified a single attempted spawn with `--updated`. The portable EXE and ZIP tests allowed intact staged bytes and refused modified bytes before Explorer handoff. The frozen lockfile check passed after pruning the unused updater dependency. The revised lockfile SHA-256 is `6ca4a33d5b5e1117cdfc82b75dfd846ada725de220d81cdf8ae649ab62033eda`.

The revision preserves the previous qualification evidence. Its tests were scoped to the trust policy, handoff and Updates settings. The definitive packages have their own inventories and hashes. Isolated Windows validation remains pending. [Windows SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)

## Approval

The owner must approve the exact build and signed manifest. The previous Windows 11 guest qualification found the association-status defects above. The replacement was tested only at targeted code and package level; laboratory update and NSIS upgrade, default-app preservation, portable verified replacement, reading semantics and independent themes remain unverified. Windows 10 testing was withdrawn by the owner, so compatibility on that OS is unverified. The previous candidate remains NO-GO; the signed replacement awaits owner qualification. Stage 09 requires separate owner authorization; no release, tag or push has been made.
