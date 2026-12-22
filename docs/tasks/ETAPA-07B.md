# Stage 07B — Security Release Gate

Stage 07B evaluates the Stage 07 working tree based on local commit `2be97833`, with Node.js `24.24.0` and pnpm `10.33.4`. The owner technically approved both stages for integration into `main` and progression to Stage 08A.

## Decision

**CONDITIONAL GO for Stage 08A, technically approved by the owner.** Stable distribution stays blocked until the Stage 08C checks below pass. The macOS release path also remains blocked on the signing and packaging dependency review. A reachable critical or high finding in the distributed desktop software or the release build blocks the stable release.

Stages 07 and 07B are integrated in one security commit. The checkpoints cover the starting base and the combined validated changes. Both stages touch IPC, dependency resolution and documentation, so one commit preserves the validated combination without reconstructing an intermediate diff. The approved source, tests, lockfile and configuration match Git tree `5d18ac3eb976dd50a35096e01a3ca3f0691837e0`. Only the roadmap and this report record the subsequent approval and integration decision.

## Advisory inventory

The Stage 07 baseline had 27 production high entries and six full-workspace critical entries. A single advisory can match multiple packages or version ranges. The table lists each distinct advisory in those sets and retains the affected locked packages and minimum fixed versions reported for each path.

| Advisory | Severity | Affected lock entries and audit scope | Minimum patched version |
| --- | --- | --- | --- |
| [GHSA-52cp-r559-cp3m](https://github.com/advisories/GHSA-52cp-r559-cp3m) | High | `UPDATE` — `js-yaml` `4.2.0` / `SITE-YAML` — `js-yaml` `3.14.2` | `>=4.3.0` (UPDATE) / `>=3.15.0` (SITE-YAML) |
| [GHSA-v2hh-gcrm-f6hx](https://github.com/advisories/GHSA-v2hh-gcrm-f6hx) | High | `URI` — `fast-uri` `3.1.2` | `>=3.1.4` |
| [GHSA-7p8r-x3mc-p8w7](https://github.com/advisories/GHSA-7p8r-x3mc-p8w7) | High | `URI` — `fast-uri` `3.1.2` | `>=3.1.5` |
| [GHSA-5p4m-2wfm-xmqj](https://github.com/advisories/GHSA-5p4m-2wfm-xmqj) | High | `SITE-YAML` — `js-yaml` `3.14.2` / `UPDATE` — `js-yaml` `4.2.0` | `>=3.15.1` (SITE-YAML) / `>=4.3.1` (UPDATE) |
| [GHSA-f65p-4m7j-42xc](https://github.com/advisories/GHSA-f65p-4m7j-42xc) | High | `URI` — `fast-uri` `3.1.2` | `>=3.1.6` |
| [GHSA-fph4-wmhf-6fwf](https://github.com/advisories/GHSA-fph4-wmhf-6fwf) | High | `URI` — `fast-uri` `3.1.2` | `>=3.1.6` |
| [GHSA-jqff-g426-hqxp](https://github.com/advisories/GHSA-jqff-g426-hqxp) | High | `URI` — `fast-uri` `3.1.2` | `>=3.1.6` |
| [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh) | High | `SITE-YAML` — `js-yaml` `3.14.2` / `UPDATE` — `js-yaml` `4.2.0` | `>=3.15.2` (SITE-YAML) / `>=4.3.2` (UPDATE) |
| [GHSA-4c8g-83qw-93j6](https://github.com/advisories/GHSA-4c8g-83qw-93j6) | High | `URI` — `fast-uri` `3.1.2` | `>=3.1.3` |
| [GHSA-qw65-cvwx-89v3](https://github.com/advisories/GHSA-qw65-cvwx-89v3) | High | `URI` — `fast-uri` `3.1.2` | `>=3.1.7` |
| [GHSA-q3jh-wrc6-jgq8](https://github.com/advisories/GHSA-q3jh-wrc6-jgq8) | High | `AXIOS` — `follow-redirects` `1.16.0` | `>=1.16.1` |
| [GHSA-8r9p-f939-6h3c](https://github.com/advisories/GHSA-8r9p-f939-6h3c) | High | `AXIOS` — `follow-redirects` `1.16.0` | `>=1.16.1` |
| [GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c) | High | `DOWNLOAD` — `undici` `7.29.1` | `>=7.30.1` |
| [GHSA-4w7w-5xrc-9h26](https://github.com/advisories/GHSA-4w7w-5xrc-9h26) | High | `DOWNLOAD` — `undici` `7.29.1` | `>=7.30.1` |
| [GHSA-2m5v-pch6-74hx](https://github.com/advisories/GHSA-2m5v-pch6-74hx) | High | `DOWNLOAD` — `undici` `7.29.1` | `>=7.30.1` |
| [GHSA-qrxm-fqhp-jwvm](https://github.com/advisories/GHSA-qrxm-fqhp-jwvm) | High | `DOWNLOAD` — `undici` `7.29.1` | `>=7.30.1` |
| [GHSA-mrwp-f3q8-3g9p](https://github.com/advisories/GHSA-mrwp-f3q8-3g9p) | High | `AXIOS` — `follow-redirects` `1.16.0` | `>=1.16.2` |
| [GHSA-9qc3-h48f-7h96](https://github.com/advisories/GHSA-9qc3-h48f-7h96) | High | `I18N` — `@intlify/core-base`, `@intlify/shared`, `vue-i18n` `11.4.16` | `>=11.4.19` |
| [GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84) | High | `SITE-PARSER` — `parse5` `7.3.0` | `>=8.1.1` |
| [GHSA-7356-3q55-jvxm](https://github.com/advisories/GHSA-7356-3q55-jvxm) | High | `I18N` — `@intlify/core-base`, `@intlify/shared`, `vue-i18n` `11.4.16` | `>=11.4.19` |
| [GHSA-23hp-3jrh-7fpw](https://github.com/advisories/GHSA-23hp-3jrh-7fpw) | Critical | `NATIVE` — `tar` `7.5.16` | `>=7.5.19` |
| [GHSA-jqcg-44mw-7w3h](https://github.com/advisories/GHSA-jqcg-44mw-7w3h) | Critical | `SITE-PROXY` — `proxy-addr` `2.0.7` | `>=2.0.8` |
| [GHSA-5gmw-xhrv-c9v3](https://github.com/advisories/GHSA-5gmw-xhrv-c9v3) | Critical | `FORMAT` — `tinypool` `2.1.0` | `>=2.1.1` |
| [GHSA-85c8-ppgw-ccpr](https://github.com/advisories/GHSA-85c8-ppgw-ccpr) | Critical | `FORMAT` — `tinypool` `2.1.0` | `>=2.1.2` |
| [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) | Critical | `LINT` — `cross-spawn` `7.0.6` | `>=7.1.0` |
| [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) | Critical | `E2E` — `vite` `8.3.5` | `>=8.3.7` |

### Distribution, reachability and disposition

| Scope and dependency chain | Desktop inclusion and path evidence | Build, CI or deployment risk and disposition |
| --- | --- | --- |
| `URI` · desktop → electron-store → conf → ajv → fast-uri | Main-process preferences use fixed application schemas. No document-controlled URI routing or remote schema loading was found. The runtime dependency can be distributed. | The builder also uses Ajv. Updated to `3.1.9` in both paths. |
| `AXIOS` · desktop → axios → follow-redirects | Axios is registered in the browser renderer. Its vulnerable Node redirect path has no call site in desktop main or preload. The dependency can remain in packaged production modules, depending on pruning. | No release task directly uses the desktop Axios instance. Pinned the affected child to `1.16.2` to cover future Node use and artifact inclusion. |
| `DOWNLOAD` · desktop → @electron-toolkit/utils → electron → @electron/get → undici | The dependency is installed through an Electron peer path. The Electron npm downloader is used during setup, while the app runs Electron's embedded network stack. No bundled desktop request calls this npm Undici path. | Network downloads for setup are reachable, especially for a release runner using a proxy or custom CA. Updated the affected dependency to `7.30.1`. Updated Node-gyp's Undici 6 path to `6.29.1`. |
| `I18N` · desktop → vue-i18n and desktop → @intlify/core-base → @intlify/shared | Bundled localization evaluates application locale entries. No use of document-authored translation templates was found. The renderer includes these packages. | Localization also runs during development. Updated both direct packages and their matching child to `11.4.22`. |
| `UPDATE` · desktop → electron-updater → js-yaml | Production packages can contain it. With no shipped feed, the Stage 07 update handlers have no normal YAML metadata request. Feed parsing will be reachable when Stage 08B enables updates. | App-builder-lib also parses build YAML. Updated 4.x to `4.3.2`. Verify the signed update metadata boundary in Stage 08B. |
| `SITE-YAML` · website → gray-matter → js-yaml | Excluded from the desktop. Website front matter reaches the parser on website builds. | A website build handling repository-supplied content can encounter the affected parser. Updated 3.x to `3.15.2` within its major line. |
| `SITE-PARSER` · website → rehype-pretty-code → rehype-parse → hast-util-from-html → parse5 | The 7.x package is website-only. Markup from website content enters this parser. No such parser path appears in desktop production. | Remains a website-build/deployment finding. The fix requires parse5 8 and a compatible parent chain. The separate desktop jsdom and Muya test copies on 8.0.1 were updated to 8.1.1. Keep the website out of the desktop release and upgrade its parser chain before deploying or consuming untrusted website content. |
| `NATIVE` · desktop → @electron/rebuild → node-gyp → tar. Desktop → electron-builder → app-builder-lib → tar also resolved to the affected version. | Build-only. The native rebuild downloads Electron headers and extracts them. The builder extracts downloaded packaging tools on applicable targets. These are release-sensitive operations even though they never run when opening a document. | Upgraded both to `8.0.2`. A bare override failed because tar 8 requires an explicit input. The lockfile-tracked Node-gyp patch passes the existing checksummed stream as the input and preserves header selection, download checks and the installed Node-gyp API. [node-tar 8.0.2 input API](https://github.com/isaacs/node-tar/blob/v8.0.2/README.md) |
| `SITE-PROXY` · website → @opennextjs/cloudflare → @opennextjs/aws → express → proxy-addr | Excluded from the desktop. The affected behavior belongs to a deployed Express proxy-trust path. No website deployment workflow is enabled here. | Updated to `2.0.8` within the same major. Revalidate proxy configuration when deploying the site. |
| `FORMAT` · Muya → eslint-plugin-format → oxfmt → tinypool | Lint-only. Muya lint executes formatter workers. Attacker control of worker options was not established in the checked-in configuration. | PR lint executes repository-controlled code. Updated to `2.1.2` and restricted workflow credentials. |
| `LINT` · root → eslint → cross-spawn | Lint tooling, excluded from desktop runtime. Windows process spawning is relevant to tools launched by lint or CI. Application document code does not drive the ESLint process. | Updated the affected copy to `7.1.1`, which also addresses later high findings on the same branch. |
| `E2E` · Muya E2E → Vite | The vulnerable dev-server executable runs in the E2E workspace. It ships no server code in desktop production. | A network-exposed test server would expose the affected behavior. Updated the Muya E2E copy to `8.3.7`, matching the Stage 07 desktop and Muya toolchains. |

Additional targeted updates addressed build-side archive handling and build dependency paths in `unzipper`, `tmp`, `@xmldom/xmldom`, `brace-expansion`, `browserslist`, `http-cache-semantics` and Muya's test-only WebSocket dependency. They did not convert the website or platform packaging toolchain to new major versions.

The final workspace production scan reports **0 critical, 1 high and 8 moderate**. The high is website-only `parse5`. The final full workspace scan reports **0 critical, 10 high, 27 moderate and 2 low**. The remaining full-workspace high findings are listed below. The scanner still exits nonzero. Captured audit JSON is local validation evidence rather than a published SBOM.

| Remaining path | Affected and fixed versions | Exposure and release treatment |
| --- | --- | --- |
| Website Cloudflare/OpenNext → AWS adapter → @node-minify/core → glob ([GHSA-5j98-mcp5-4vw2](https://github.com/advisories/GHSA-5j98-mcp5-4vw2)) | `10.3.3` → `10.5.0` | Website build tool. No reach into the desktop collector or release scripts. Review CLI use and upgrade before a website release. |
| Website ESLint config → eslint-plugin-react-hooks → zod ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)) | `4.6.5` → `4.6.6` | Website lint tooling. No website deploy or lint path in the desktop release build. Patch when maintaining the website. |
| Website Cloudflare/OpenNext → AWS adapter → Express → body-parser ([GHSA-27r3-jxmh-p828](https://github.com/advisories/GHSA-27r3-jxmh-p828)) | `2.3.0` → `2.4.0` | Potentially reachable on a deployed website request path. Separate from desktop release. Patch before deployment. |
| Website Cloudflare/OpenNext → dotenvx → Undici ([GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c), [GHSA-2m5v-pch6-74hx](https://github.com/advisories/GHSA-2m5v-pch6-74hx), [GHSA-qrxm-fqhp-jwvm](https://github.com/advisories/GHSA-qrxm-fqhp-jwvm)) | `6.29.0` → `6.29.1` | Affected HTTP client in the website tooling, separate from the patched Electron and Node-gyp chains. Patch before running the website build against untrusted endpoints. |
| Website Wrangler → Miniflare → ws ([GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)) | `8.21.0` → `8.23.0` | Website local simulation tooling. Keep its server local and patch before remote exposure. |
| Desktop builder → app-builder-lib → plist and app-builder-lib → @electron/osx-sign → plist ([GHSA-rwwr-mcmf-whxp](https://github.com/advisories/GHSA-rwwr-mcmf-whxp)) | `3.1.0`, `3.1.1` → `5.0.1` | The advisory concerns binary property-list parsing. The source paths are macOS packager and signing operations, outside the planned Windows x64 release job. No macOS distribution clearance. Verify a compatible builder/signing update and macOS packaging before release on that platform. |
| Website parse5 ([GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84)) | `7.3.0` → `8.1.1` | See `SITE-PARSER` above. Require a separate website dependency and build check. |

## Electron and privileged operations

The baseline Electron `45.0.0` embeds Chromium `156.0.8078.48` and Node.js `24.22.0`. The root and desktop now pin `45.8.2`, the latest published stable 45.x release checked for this gate. It embeds Chromium `156.0.8078.159` and Node.js `24.24.0`. Releases in between include upstream fixes across Chromium, PDFium, ANGLE, V8 and other components. Node `24.24.0` is an official security release. [Baseline release](https://releases.electronjs.org/release/v45.0.0) · [45.8.0 backports](https://releases.electronjs.org/release/v45.8.0) · [45.8.2 release](https://releases.electronjs.org/release/v45.8.2) · [Node.js security release](https://nodejs.org/en/blog/release/v24.24.0)

Electron advisories [GHSA-5q23-9fhh-mfv4](https://github.com/electron/electron/security/advisories/GHSA-5q23-9fhh-mfv4) and [GHSA-296p-m29w-w257](https://github.com/electron/electron/security/advisories/GHSA-296p-m29w-w257) cover `45.0.0` and were fixed in `45.1.0`. Markdown Core does not use `protocol.registerSource`. The second advisory concerns macOS, where packaged ASAR integrity is relevant. Both are fixed by the selected upgrade. The final release check must consult Electron, Chromium and Node advisories again because the npm audit only covers the package graph. [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security)

- The sandbox, context isolation, default-denied permissions, navigation restrictions, clipboard ticket checks and offline preferences retain their Stage 07 behavior. Sender validation constrains the IPC origin. A compromised top-level editor frame still has the operations expressly exposed to it.
- Generic create, move, copy and unlink requests now require open-document or project scope. Canonical checks cover existing ancestors before creation. Empty file creation uses exclusive writes. Export CSS reads and directory enumeration stay under the export theme directory. Files picked through the native image save dialog receive a one-use, per-window authorization. Image insertion uses the configured image folder or the open workspace, and source images require the authorized resource scope.
- The real Settings window owns image-folder and uploader configuration changes. Commands used for uploader detection are limited to PicGo. The save dialog validates its image filters and path selection before granting writes. Native user confirmation still gates upload requests. File ownership checks remain subject to concurrent local path changes. Main-process preferences and session endpoints retain their own scope and schema checks. IPC does not promise confinement after arbitrary code execution in the main process or after a local user has granted a broad project root.
- Pandoc retains its explicit import and export workflows. A local executable and the resources it elects to read remain outside the renderer's network rule. Release qualification should keep that external tool out of the trusted release artifact unless its own dependencies and configuration have been reviewed.

## CI and artifact provenance

- All seven upstream action references were pinned to full commits resolved from their upstream tags. Annotated tags were peeled to commits and the upstream action manifests were compared by tag and commit. Checkout leaves no stored credentials. Build and test jobs have read-only repository content scope. The isolated, same-repository PR-comment job retains only the write permission it requires for a PR comment and read access to workflow artifacts. Setup and native rebuild no longer receive an explicitly injected repository token.
- The workflow still produces PR artifacts for review. These outputs originate from PR code and are not approved distribution artifacts. The future release must use a reviewed source commit, frozen lockfile, a recorded runner and toolchain, approved inputs, and a signed manifest of distributable outputs. Do not promote an arbitrary PR artifact into the update channel. [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use)
- Installation uses the lockfile with lifecycle scripts disabled. Postinstall no longer runs a package add to repair missing optional source, uses the locked Electron package's bundled archive checksums, and has no automatic alternate mirror. It requires a complete version-matched runtime before rebuilding modules. Native code is built against Electron's vendor headers. The Node-gyp patch preserves checksum processing. OS build dependencies and builder-distributed tooling remain external inputs. Record and verify their provenance for the release runner and keep signing credentials outside the tasks that compile PR code.
- Publishing stays disabled. Stage 08B designs the update and signing mechanism. Stage 09 is the first authorized publication point and requires explicit owner approval.

## Windows line-ending contract

`Preference.getPreferredEol()` chooses CRLF for a new Windows document when the setting is Default, and LF on other platforms. An explicit preference overrides that default. Existing files keep their detected line ending unless automatic normalization is enabled. Muya keeps editable text in LF internally. The save path applies the stored output format. The dirty-draft test previously compared the raw disk file to the LF editor model without applying the expected Windows format.

The close-and-save assertions now compare exact disk text using the expected newline and separately compare the restored editor text and saved state. Existing LF is still covered, and a new existing-CRLF case asserts both the exact CRLF output and restoration. Production line-ending code was left as implemented.

## Validation

| Check | Result |
| --- | --- |
| Frozen pnpm installation and audits | The lockfile includes the transitive pins and Node-gyp patch hash. Frozen installation passed with lifecycle scripts disabled. Repeated audits after resolving the changed build paths produced the final counts above. |
| Native build and runtime load | The patched extractor successfully extracted the vendor headers and reached MSVC. The integrated wrapper hit a compiler-generated-file path error for CED in this long worktree. With the same workspace mounted temporarily at a short drive path, patched Node-gyp rebuilt CED, Keytar and native-keymap against isolated Electron 45.8.2 headers. All three fresh binaries loaded in Electron 45.8.2, which reported Chromium 156.0.8078.159, Node.js 24.24.0 and module ABI 150. The temporary drive was removed. |
| Type, source, license and workflow checks | Typecheck, scoped ESLint and license validation passed. The updated Vue I18n notices retain identical license text. Parsed 12 workflow/action YAML files and verified 19 upstream action uses pinned to full SHA references. Hosted CI was outside this validation run. |
| Desktop build and unit tests | `pnpm run build:unpack` passed. All 25 targeted sender, path and mocked clipboard tests passed. The initial tar override alone failed the native extraction API check and was replaced with the lockfile-tracked adaptation before the final tests. |
| Windows desktop smoke | 18 targeted Electron tests passed on 45.8.2. They covered PDF export, offline document rendering and PlantUML opt-in, dirty close and recovery, LF/CRLF output, file creation in a collapsed project tree, and saving uploader settings through the Settings window. Smoke tests used an unpackaged build, disposable profiles and synthetic files or a loopback endpoint. No clipboard access or native file-association changes were made. |

## Mandatory Stage 08C release verification

- Verify packaged Electron versions, ASAR integrity and fuse values on the signed Windows 10/11 x64 installer and portable executable. Record the production inventory from both deliverables and re-run dependency and runtime advisory checks.
- Exercise setup, upgrades and uninstallation in isolated Windows profiles or VMs. Verify file-association selection, Windows Default Apps behavior, activation with spaces and Unicode, and removal of Markdown Core's own registrations. Owner associations remain outside automated tests.
- Use the real native dirty-close dialogs for Save, Don't Save, Cancel, Escape and window close. Verify one and several dirty documents, whole-window close, application quit, document recovery and CRLF/LF preservation.
- Launch packaged installed and portable apps offline. Verify local documents, images, export, and recovery. Exercise explicit online opt-ins and installed/portable update decisions against synthetic signed releases. Check signature and integrity enforcement, rollback rules, and preservation of unsaved work.
- Review the release build inputs and provenance before signing. Publish only after approval in Stage 09. Any unmitigated reachable critical or high on a distributed or release build path blocks stable distribution.
