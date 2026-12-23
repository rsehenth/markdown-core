# Stage 10D — Markdown Core 1.1.0 release candidate

Windows x64 and Linux x64 are the stable release targets. macOS Apple Silicon and Intel remain experimental. Production signing, remote macOS execution and publication require separate owner approval.

## Source and toolchain

The release snapshot starts from public Windows 1.0.0 and incorporates the technically approved Stage 10C application. The original development history is retained locally. Historical screenshots were reviewed as synthetic test fixtures and the README retains its banner and three images.

- Node.js 24.24.0, pnpm 10.33.4, Electron 45.8.2.
- Frozen lockfile, including the AppImage AppRun patch.
- Windows x64 NSIS, portable EXE and ZIP. Linux x64 AppImage and DEB.
- Linux runtime qualification is scoped to WSL Ubuntu 26.04 with WSLg.
- The Windows NSIS package awaits manual owner homologation.
- The Stage 10B macOS artifacts are retained. A new run of the reviewed workflow awaits authorization. The macOS production updater stays disabled.

## Update metadata

The Windows manifest preserves the public Windows 1.0.0 schema 1 and the Linux manifest uses schema 2. The detached production signatures follow artifact approval under the existing local custody procedure. See the [release manual](../RELEASE-MANUAL.html).

## Evidence

Candidate build and validation results will be recorded here before publication review.
