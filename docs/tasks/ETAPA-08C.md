# Stage 08C — Final Windows release qualification

**Target:** Markdown Core 1.0.0 stable, Windows x64.

**Production decision: NO-GO.** The owner approved manifest-only signing and the exclusive Markdown Core public SPKI. Rebuilding and signing the final release metadata, plus installation, upgrade, and uninstallation on isolated Windows 10 and Windows 11, remain release gates.

## Baseline and provenance

The clean local `main` was `b79ddcd1ae1b4f2d5f1245c08c193a166500825e`, the owner-approved Stage 08B integration, 11 commits ahead of the local `origin/main` reference. The Stage 08C worktree was fast-forwarded from `cd8e7e6b`. A separate, freshly checked out build worktree used that exact commit plus the uncommitted Stage 08C source patch. The two worktrees produced the same patch SHA-256, `f3092d5e5426eb69e7686b57296831632e36262667fa6db983a238fe913dd47f`. [Architecture](../ARCHITECTURE.md) · [Roadmap](../../ROADMAP.md) · [Stage 08B](ETAPA-08B.md)

The root and desktop package versions are `1.0.0`. The desktop package supplies the version shown in About and the CLI and consumed by the update gate and packaging. MarkText `v0.24.0` remains credited as the upstream base. The package ships Markdown Core's MIT license, third-party notices, and the Electron and Chromium license files.

## Local artifacts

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

Electron's published 45.x fixes for the recent certificate and window-policy issues precede `45.8.2`. The protocol and macOS ASAR advisories were fixed in `45.1.0`. Chromium `156.0.8078.159` matches the December 17 Extended Stable security update, and the December Node.js 24.x security release is `24.24.0`. These checks cover the identified vendor advisories at qualification time. [Electron advisories](https://github.com/electron/electron/security/advisories) · [Chromium Extended Stable updates](https://chromereleases.googleblog.com/2026/12/extended-stable-update-for-desktop_01884818848.html) · [Node.js December security releases](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)

The locked builder defaults to 7za `24.09`, which predates published fixes for archive extraction. Final archive creation and verification use the builder vendor's `7zip@1.1.0` bundle (7-Zip `26.05` x64), selected through `ELECTRON_BUILDER_7ZIP_PATH`. The published SHA-256 for that archive is `032e591acc4c0eb3f2e1fc05ff3ec867e57f63369c74d13c0c73f973cae5fd6a`. The verified NSIS `1.2.1` archive SHA-256 is `56997fdefe25e7928a1a68b4583d08b240b66cf660234053b20131a74cc082f4`. Qualification used vendor inputs checked by digest and project-produced archives. [7-Zip builder bundle](https://github.com/electron-userland/electron-builder-binaries/releases/tag/7zip%401.1.0) · [Published builder checksum](https://github.com/electron-userland/electron-builder/blob/master/packages/app-builder-lib/src/toolsets/7zip.ts)

### Reproducing the Windows build

Use the source patch and lockfile identified in this report in a fresh, short-path Windows x64 checkout. Set `ELECTRON_BUILDER_NSIS_DIR` and `ELECTRON_BUILDER_7ZIP_PATH` to the verified tools above. From the checkout root, run:

```powershell
pnpm install --frozen-lockfile --ignore-scripts --filter "markdown-core..." --filter markdown-core-monorepo
pnpm tsx scripts/postinstall.ts
pnpm run build:unpack
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
pnpm -C packages/desktop exec electron-builder --win --x64 --publish never --config build/windows/release.yml
```

The qualification build staged the application once and used the same unpacked payload for the three targets. The recorded hashes identify those binaries. The manifest-only policy removes the updater package and changes the application bundle. Build from the revised source and record new hashes for the release artifacts. Byte-for-byte equivalence of two independent clean builds was outside this run.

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

The revision preserves the previous qualification evidence. Its tests were scoped to the trust policy, handoff and Updates settings. The historical candidates have not been rebuilt with this revision. The revised final packages require new inventory, hashes and isolated Windows validation. [Windows SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)

## Approval

The final build must embed the approved SPKI. Its signed manifest must identify the exact delivered artifacts, and the owner must approve both. Windows 10 and Windows 11 guest validation remains pending, including installation, upgrade with synthetic signed metadata, uninstall, association preservation and native dialogs. Hyper-V and Windows Sandbox restrictions remain in effect. Stage 09 requires separate owner authorization. The Stage 08C work remains local and awaits owner homologation.
