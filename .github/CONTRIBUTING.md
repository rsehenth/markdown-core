# Markdown Core Contributing Guide

Thank you for your interest in contributing to Markdown Core. Markdown Core is an open-source Markdown editor and viewer derived from MarkText (MIT). Before submitting a contribution, please read these guidelines and [AGENTS.md](../AGENTS.md).

## Philosophy

Keep things clean, clear and minimal. Preserve MarkText's stability and editing engine while improving the experience for developers, technical documentation, code, logs and reports. Markdown Core is not intended to become a full IDE.

## The One Rule

**You must understand the code you submit.** If you cannot explain what your changes do and how they interact with the rest of the system, the change will be closed.

Using AI to write code is fine. Submitting AI-generated code that you do not understand is not.

If you use an agent, run it from the Markdown Core root directory so that it can automatically pick up `AGENTS.md`. Your agent must follow the rules and guidelines in that file.

## Issue and PR Guidelines

Before opening an Issue or PR, search existing Issues and PRs to avoid duplicates. Follow the [Issue template](https://github.com/rsehenth/markdown-core/tree/main/.github/ISSUE_TEMPLATE/) and [PR template](https://github.com/rsehenth/markdown-core/blob/main/.github/PULL_REQUEST_TEMPLATE.md) when submitting them.

Issues and PRs should follow the single-purpose principle: **one Issue should address one problem, and one PR should fix one issue or a set of closely related changes.**

When submitting a PR:

- Target the `main` branch.
- Reference the related Issue in the PR description.
- Follow the [Commenting Guidelines](https://github.com/rsehenth/markdown-core/blob/main/.github/COMMENTING-GUIDELINES.md).
- Run only the tests relevant to your change, following [AGENTS.md](../AGENTS.md).
- Run `pnpm run typecheck` when changing TypeScript code and `pnpm run lint` before submitting.
- Keep documentation for Markdown Core in English.
- Preserve the MIT license and upstream MarkText attribution.

## Where Should I Start?

Look for Issues labeled `bug`, `help wanted`, or `feature request` in the [Issue tracker](https://github.com/rsehenth/markdown-core/issues). For larger changes, discuss the proposed solution in an Issue before starting work.

## Developer Documentation

- [Architecture](../docs/ARCHITECTURE.md)
- [Roadmap](../ROADMAP.md)
- [AGENTS.md](../AGENTS.md)
