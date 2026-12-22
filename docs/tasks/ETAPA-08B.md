# Stage 08B — Secure automatic updates and release signing

**Status:** The owner technically approved Stage 08B and its integration into local `main`. Production updates remain disabled pending formal approval of the Markdown Core signing identities and packaged Windows validation.

## Baseline and reference

The official checkout was clean on local `main` at `8c82a75609f36a235533a0d04eff11294d7f3c33` (approved Stage 08A) and ten commits ahead of its local `origin/main` reference. The Stage 08B worktree was fast-forwarded from `cd8e7e6b` before editing. The official checkout and WinCore Manager were read in place. The baseline version remains `0.24.0`.

WinCore Manager was reviewed at local commit `610beaa` (1.1.6). Its GitHub client paginates published releases, checks repository identity, compares semantic versions, and prefers the newest compatible signed offer when a publisher pin exists. Its distribution manifest binds package identity and compatibility. `ReleaseTrust.cs` validates detached 64-byte IEEE P1363 ECDSA P-256/SHA-256 proofs against Base64 DER SPKI. Installed and portable paths verify package hashes. The portable path verifies a signed archive, checks staged file hashes and delegates the replacement and rollback to a separate helper. The packager invokes an external signer with an input and output filename. The release script checks the approved tag, commit, CI and artifacts, uploads to a draft, checks the uploaded bytes and promotes the exact draft after owner authorization. Its Windows Authenticode workflow separately checks the certificate and timestamp where applicable. [WinCore Manager source](https://github.com/rsehenth/WinCore-Manager/tree/610beaa) ·

## Discovery and verification

| Boundary | Policy |
| --- | --- |
| Discovery | The main process requests the public GitHub Releases list for `rsehenth/markdown-core`. It compares up to five pages of 30 results by numeric SemVer precedence, rejects draft and prerelease flags, requires a published timestamp and recognizes canonical `vMAJOR.MINOR.PATCH` tags. The expected first tags are `v1.0.0`, `v1.0.1` and `v1.1.0`. A plain Git tag provides no offer. An incomplete highest stable release surfaces an error. [GitHub Releases API](https://docs.github.com/en/rest/releases/releases#list-releases) |
| Fetching | Metadata and the selected artifact are requested from exact, locally constructed release asset URLs. One HTTPS redirect to the GitHub release CDN is allowed. Requests omit credentials, use a constant product user agent and carry no document, profile, clipboard or device data. No telemetry was added. [GitHub release assets](https://docs.github.com/en/rest/releases/assets#get-a-release-asset) |
| Metadata | `markdown-core-update.json` is bounded UTF-8 JSON with a fixed serialization. The manifest binds schema, `com.markdowncore.app`, repository, channel, version, tag, plain-text release notes and the artifact list. Each artifact binds Windows, architecture, distribution, exact asset name, size and SHA-256. A detached `.sig` signs the exact bytes using P-256 with SHA-256 and IEEE P1363 encoding. Parsing rejects unknown and duplicate fields. The installed version must be older. [Node.js crypto primitives](https://nodejs.org/docs/latest-v24.x/api/crypto.html) |
| Artifact | Transfer bytes and duration are bounded. Downloads go into randomly named directories under the profile. Only a verified download becomes available for install or manual replacement. Cancellation and ordinary failures clean partial files. Stale staging from abrupt stops is pruned after seven days on a subsequent download. |
| Authenticode | Each downloaded EXE requires Windows to report a valid embedded signature and the leaf certificate SHA-256 to match the bundled pin. Errors and tool failure reject the file. The ZIP container is authenticated by the signed manifest's SHA-256. Windows may perform trust and revocation checks under OS policy. [Windows signature verification](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/get-authenticodesignature?view=powershell-5.1) |

The application starts and edits offline. The automatic check is off by default and starts at least a minute after launch or opt-in, with at least 24 hours between automatic checks and the last attempt. Turning it off cancels a background check. Manual discovery attempts have a one-minute cooldown and a one-hour cooldown after a GitHub rate-limit response. Each discovery attempt has a 15-second deadline. Each explicit download or retry has a ten-minute deadline and a signed size capped at 512 MiB. The updater sends no follow-up request after a failed attempt without a user action or the next scheduled check.

## Installed and portable updates

- **Installed NSIS.** The NSIS script places a distribution marker and retains existing file-association selections on update. The user chooses Install update and accepts a native confirmation. The regular session-close transaction checkpoints all editor windows and resolves unsaved edits. Cancel or a failed save blocks installation. Once all editors close, the updater rechecks the digest and Windows signer. It checks again that no editor opened while verification ran, then invokes the existing interactive NSIS handoff with installation on ordinary quit and forced restart disabled. User preferences, recent files, themes, documents and recovery remain in the existing profile. [Electron app lifecycle](https://github.com/electron/electron/blob/v45.8.2/docs/api/app.md) · [electron-updater NSIS handoff](https://github.com/electron-userland/electron-builder/blob/v26.18.1/packages/electron-updater/src/NsisUpdater.ts)
- **Portable EXE.** The portable launcher uses the `markdown-core-user-data` folder beside the external executable unless the user supplies a profile path. Settings shows the verified download in Explorer. Copy the new EXE out of staging, close all Markdown Core windows, replace the previous EXE and start the replacement in the same folder. Keep the profile folder. The updater does not launch or replace the executable.
- **Portable ZIP.** The ZIP uses the same verified-download workflow. Extract to a new folder, close the old instance and replace the application files manually. Preserve a side-by-side profile folder if one exists. An NSIS build created before the distribution marker was introduced requires a manual bootstrap to enter the NSIS update path.

## Settings screenshots

The English capture shows synthetic verified state delivered to the real Settings renderer over IPC. The Portuguese capture shows the actual unpackaged update gate. Both were captured in disposable profiles.

![English Updates settings with a synthetic verified update](../assets/etapa-08b/01-en-us-verified-fixture.png)

![Brazilian Portuguese Updates settings in an unpackaged build](../assets/etapa-08b/02-pt-br-unpackaged.png)

## Owner-controlled signing and publication

### Public key and verification

The production updater trusts the approved P-256 public SPKI embedded in the application. Verify the SHA-256 fingerprint of the DER SPKI independently before using it to verify any manifest. Test keys are separate from the production trust configuration.

A change to the embedded key requires an independently authenticated bootstrap build. The update feed cannot replace the embedded key.

### Local artifact preparation

1. Select the approved build and verify its CI, dependency review and Windows qualification record.
2. Under the original Stage 08B policy, complete and verify Windows Authenticode signing before calculating artifact hashes. Use the installer, portable executable and ZIP from the same approved build. The manifest names those exact files and records their sizes and SHA-256 digests.
3. Use the authorized signing procedure to obtain an ECDSA P-256/SHA-256 signature over the exact manifest bytes. The detached signature uses 64-byte IEEE P1363 encoding.
4. Run the release verifier with the approved public SPKI and its SHA-256 fingerprint. It verifies the manifest signature and independently checks the size and hash of each listed artifact.

### Future manual publication

After separate owner approval, confirm that the canonical tag points to the approved public release commit. Create a GitHub Releases draft with the reviewed notes, three verified packages, manifest and detached signature. Compare the draft asset names, sizes and hashes with the approved files. Publish only after approval of that exact draft.

## Validation

Validation ran on Windows x64 with Node.js `24.24.0`, pnpm `10.33.4`, Electron `45.8.2`, Chromium `156.0.8078.159` and Electron module ABI `150`. The frozen install passed. The explicit postinstall reached the Stage 07B baseline CED compiler path failure (`C1083`) in the long worktree. For smoke testing, the matching CED, Keytar and native-keymap binaries were copied from the already rebuilt official checkout. All three loaded under the pinned Electron runtime. Fresh native rebuilding in a short release checkout remains part of release validation. [Stage 07B evidence](ETAPA-07B.md) · [Electron 45.8.2 release](https://releases.electronjs.org/release/v45.8.2)

| Check | Result |
| --- | --- |
| Targeted Vitest | **106 passed** across secure updates, startup close coordination, locale validation and preference schema/search. Covered stable ordering, invalid signatures, signed malformed metadata, tampering, platform compatibility, unexpected URLs, credential-free bounded redirects, offline and rate-limit results, cancellation, interruption and modified downloaded bytes. The Windows verifier rejected an unsigned synthetic file. |
| Release CLI | Local preparation generated the manifest and hashes. The external signing adapter accepted a 64-byte proof created with an ephemeral P-256 key. Full verification accepted an unexecuted copy of the official signed Node runtime as the EXE fixture and rejected an incorrect certificate pin. The fixture used the vendor's existing embedded signature. No signing credentials for the vendor or Markdown Core were used. |
| Electron smoke | **4 passed**. An unpackaged Brazilian Portuguese session edited locally and displayed the update gate. The English Settings renderer displayed the synthetic verified update and dispatched the explicit action to an inert IPC fixture. The multi-window quit checks verified that Cancel preserves dirty documents and that Save commits all edited windows before shutdown. The existing multi-window test helper initially timed out by emitting a pre-Stage 07B internal event through `ipcMain`. The helper now invokes the normal New Window command. |
| Typecheck and lint | `pnpm run typecheck` passed. Scoped ESLint reported zero errors and 12 pre-existing non-null assertion warnings. |
| Unpacked bundle | Passed with 14 locales and 953 keys. The build emitted the existing CodeMirror dynamic-import and bundle-size warnings. New update strings are localized in `en` and `pt`. The other locale files carry the English fallback strings for parity. |
| Production dependency audit | `pnpm audit --prod --json` reported zero critical, one high and eight moderate advisories, matching the Stage 07B totals. The high remains `parse5` in the website workspace (GHSA-wp8c-jm64-5g84). The advisory exit status remains 1. The desktop fuses, renderer isolation and dependency lockfile are unchanged. [Stage 07B release gate](ETAPA-07B.md) |

## Stage 08C handoff

Technical approval covers the Stage 08B implementation and isolated validation. The approved tests were retained as evidence for the local integration. A production release still requires formal approval of the metadata SPKI and Windows signing certificate, plus verified signatures on the actual packaged binaries. Stage 08C must exercise clean NSIS install, upgrade and uninstall, file-association preservation, pending update revalidation, packaged fuses, portable manual replacement, download interruption and native dirty-document prompts in an isolated Windows environment. The Stage 08B tests did not compile or execute an installer, replace a portable executable or use the owner's clipboard. Integration is local. Public release, metadata publication and Stage 08C are outside this approval.
