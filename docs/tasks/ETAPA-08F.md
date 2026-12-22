# Stage 08F — Public README and project presentation

**Status: awaiting owner approval.** Documentation only. Based on `d61fa2f9`, the commit that closed Stage 08D. No push, tag or release was made.

## Delivered

- New `README.md`: header, overview, features, screenshots, downloads, compatibility, security and privacy, build instructions, roadmap and credits. It follows the presentation order of the WinCore Manager README without copying its content.
- `docs/assets/readme/banner.svg`: an original banner around the official mark from `packages/desktop/build/icons/markdown-core.svg`. It has its own background, so it reads the same in GitHub light and dark themes.
- Three screenshots, each 1920 x 1280 and under 60 KiB: a technical report in the dark theme (Reading mode), an API guide in the light theme (Editing mode) and the welcome guide on the Appearance step.
- Upstream attribution, copyright notices and the MIT license are kept. The detailed identity and upstream tables of the previous README remain in `AGENTS.md` and `docs/ARCHITECTURE.md`.

## Screenshot method

The screenshots come from a copy of the unpacked definitive build (built from `1b53d9ca`), captured over the Chromium debugging protocol at 1440 x 960 with a 4:3 scale factor, then reduced to a 256-color PNG palette. The documents are synthetic. Each run used a temporary profile. The welcome document and guide are the ones the application ships.

## Validation

| Check | Result |
| --- | --- |
| Relative links, images and in-page anchors in the README | 29 targets, none broken |
| Local rendering in light and dark | Reviewed |
| Final installer, portable EXE, ZIP, `app.asar` and `MarkdownCore.exe` | SHA-256 recorded before capture and unchanged afterwards |
| Application source | No change since `1b53d9ca` |

No build, test suite or virtual machine was run.

## Claims and limits

- Compatibility wording follows [Stage 08C](ETAPA-08C.md) and [Stage 08D](ETAPA-08D.md): Windows 10 is untested, and the definitive packages were not installed on a separate machine.
- The README points to GitHub Releases without stating that 1.0.0 is published.
- The preview was rendered locally, not by GitHub. Badges load from `img.shields.io`.

## Open items for the owner

- This work is on the release branch. `main` is still at Stage 08B and needs these commits before the public README matches the product.
- `docs/assets/logo-small.png`, `docs/assets/marktext.png` and `docs/i18n/` are upstream MarkText material that the new README does not use. They were left in place.
