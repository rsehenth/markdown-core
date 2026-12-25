# Release 1.3.0

## Source and scope

- Markdown Core 1.3.0 starts from `60a44e79`, four commits above the public `main` (`8c42899f`). It adds the version, the Welcome Board text and documentation; no feature code changes.
- It contains heading insertion, the path bar, the update notice, the performance work and the document icon. See the [changelog](../../CHANGELOG.md) and the [post-1.2.0 audit](AUDIT-POST-1.2.0.md).
- Packages: Windows x64 NSIS, portable and ZIP; Linux x64 AppImage and DEB. macOS stays experimental and is not part of the release.
- Dependencies, the lockfile, the updater's public key, the manifest schemas and the manifest verifier are unchanged since 1.2.0.

## Owner homologation

On December 25, 2026 the owner reported having homologated the builds on another notebook and authorized the preparation and publication of 1.3.0. The builds, scenarios and individual results were not specified, so this report does not attribute any result to that homologation. Installation tests were not repeated on the build machine, at the owner's request.

## Updater checks before the release

On December 25, 2026, test builds of `60a44e79` ran with disposable profiles against the public 1.2.0 release. They reported version 1.1.0 or 1.3.0 and used a test application ID.

**Observed**

- The notice appeared about a minute after launch. With the welcome guide open, it waited until the guide closed. **View details** opened Preferences → Updates, and a dismissed version was not announced after a restart.
- The ZIP, setup and portable packages were downloaded by the application. Signature, size and SHA-256 were verified, and the files matched the published ones.
- The build reporting 1.3.0 said it was up to date and showed no notice.

**Simulated**

- The installed and portable distributions were selected by a marker file and an environment variable.
- The date of the last check was moved back to test the restart.

## Candidate checks

Windows 11 x64, Node.js 24.24.0 and pnpm 10.33.4, with disposable profiles.

- Type checking, ESLint on the changed files, Prettier and 181 unit tests in 10 files passed. They cover the Welcome Board state, locales, updater, associations, navigation and renderer security.
- Playwright: 12 scenarios in 5 files, listed first, on the Welcome Board, update notice, path bar, heading insertion and source navigation, with the clipboard fenced where relevant. Eleven passed. The first start with a file failed once because its document was marked as unsaved.
- That failure came from the physical keyboard. Test windows take the focus, and a recorded occurrence shows a real Backspace, which no test sends, reaching the editor just before the welcome guide opened. The file on disk did not change. The scenario passed 21 consecutive runs without the recorder.

- Two further scenarios, on Log Analysis and reading presets, passed while the README screenshots were recreated with fictitious documents.

## Packages

All five packages were built from `2ce76da4ea8461460950c063201084e9aeb302f1` in clean checkouts, on Windows and on Ubuntu under WSL, with the frozen lockfile. Later commits change only documentation and README screenshots.

- The three Windows packages share 113 identical files; the setup and portable packages add only the elevation helper. AppImage and DEB contain the same executable and resources, and neither desktop entry disables the sandbox.
- Both ASAR archives passed SHA-256 verification for 18,945 packed members. Version 1.3.0, the approved public key, the content security policy, five Electron fuses and the new document icon were confirmed. The Windows executables have no Authenticode signature.
- The manifest code of 1.0.0, 1.1.0 and 1.2.0 accepted the Windows manifest and reproduced it byte for byte. The 1.1.0 and 1.2.0 code read the Linux manifest identically.
- The extracted ZIP opened with a new profile and kept an existing, edited `Welcome.md`. The portable package opened a fictitious document and did not change it. The Linux packages were not launched.

| Artifact                                   |       Bytes | SHA-256                                                            |
| ------------------------------------------ | ----------: | ------------------------------------------------------------------ |
| `markdown-core-win-x64-1.3.0-setup.exe`    | 154,009,985 | `aa777728caca91e95e3f5c02027c9bd7b49a8aae933d0bc6cc7d357a52c8711d` |
| `markdown-core-win-x64-1.3.0-portable.exe` | 134,844,709 | `22931ea2ff4341796acf6e6d74a9454a018fe1858cfbd619be5d0347ca7858cc` |
| `markdown-core-win-x64-1.3.0.zip`          | 193,741,343 | `869d7872fe46f45379f9e450332a0eee1b75b4ec4e1c46954e8326dcf17c103f` |
| `markdown-core-linux-x64-1.3.0.AppImage`   | 164,510,780 | `6efe27e42b4332e34a0d6965fff6ad616261cf21e5fc25977125e283ab7a1915` |
| `markdown-core-linux-x64-1.3.0.deb`        | 138,531,148 | `9885c4e827419e3dce30a12b3fed5ee1f5f7f49ab9b52055d4a506484c86dd18` |
| `markdown-core-update.json`                |       1,402 | `7ef21cf645f312d0598c4e5e84f1fbbefdbca5cf1a0254d61532c8688fc17585` |
| `markdown-core-update-linux.json`          |       1,233 | `bf3de579e307e0650b17618348d98a979e797aba724d5d612d47d091fc6e11f3` |

## Production signing

The owner ran the approved signing procedure locally on December 25, 2026. The private key stayed in the owner's custody and was not read or copied. After signing:

- The release CLI verified both 64-byte detached signatures with the approved public key. The five packages and both manifests still matched the table above.
- Without network access, the published 1.0.0, 1.1.0 and 1.2.0 updater source offered the matching signed 1.3.0 Windows packages. The 1.1.0 and 1.2.0 source also offered the Linux packages. Each package matched its size and SHA-256.
- Each of these updaters rejected an altered manifest and an altered signature. The 1.3.0 updater reported that 1.3.0 is current.

| Signature                             | SHA-256                                                            |
| ------------------------------------- | ------------------------------------------------------------------ |
| `markdown-core-update.json.sig`       | `454e647e75c076f12ba2caa71e5e0dbdba3141036792245aae2b115cf279282b` |
| `markdown-core-update-linux.json.sig` | `f12f2a9a1eab5be143b0c975ba13ef948744148fc3c309a43000e86b13c31269` |

## Publication

The owner authorized the integration, tag and publication. Markdown Core 1.3.0 was published as the Latest release on December 25, 2026 at 12:48:51 UTC: [release notes and downloads](https://github.com/rsehenth/markdown-core/releases/tag/v1.3.0).

- `main` advanced by fast-forward from `8c42899f` to `b28ec471`, and the [license check](https://github.com/rsehenth/markdown-core/actions/runs/51786854967) passed. The annotated tag `v1.3.0` points to `b28ec471`. The packages were built from `2ce76da4`; only documentation and README screenshots differ.
- The release has nine attachments: five packages, two manifests and two signatures. All nine were downloaded from their public URLs without authentication and matched the approved SHA-256 values. Both manifest signatures verified against the approved public key.
- Through the public channel, the published 1.0.0, 1.1.0 and 1.2.0 updater source offered the 1.3.0 Windows packages. The 1.1.0 and 1.2.0 source, given Linux targets on Windows, offered the AppImage and DEB. The 1.3.0 updater reported that 1.3.0 is current.
- Releases 1.0.0, 1.1.0 and 1.2.0 remain available with all their attachments.

The updater checks ran the source under Node.js. After publication, no application was launched, and no update was downloaded by the application or installed.

## Not observed on the build machine

- **An installation performed by the updater.** The install button was never pressed.
- **The document icon applied by the installer.** The icon was seen in Explorer through a temporary association, in the dark theme only.
- Clean installation, reinstallation, manual upgrade and uninstallation of 1.3.0. The installer would replace the owner's installation.
- Windows 10, Windows on ARM and Linux execution. Linux functional evidence dates from 1.1.0.
- Screen readers, native review of the new translations and the complete test suites. The [open validation issue](../../ROADMAP.md#open-validation-issue) remains open.
