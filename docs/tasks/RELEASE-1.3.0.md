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

## Not observed on the build machine

- **An installation performed by the updater.** The install button was never pressed.
- **The document icon applied by the installer.** The icon was seen in Explorer through a temporary association, in the dark theme only.
- Clean installation, reinstallation, manual upgrade and uninstallation of 1.3.0. The installer would replace the owner's installation.
- Windows 10, Windows on ARM and Linux execution. Linux functional evidence dates from 1.1.0.
- Screen readers, native review of the new translations and the complete test suites. The [open validation issue](../../ROADMAP.md#open-validation-issue) remains open.
