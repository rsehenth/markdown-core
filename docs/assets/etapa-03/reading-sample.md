# Deployment guide

This guide covers `pnpm install`, versioned builds, and a [reference link](https://example.com). See the release note.[^release]

## Checklist

- Review the change.
- [x] Validate the package.
- [ ] Publish after approval.

| Command | Purpose |
| --- | --- |
| `pnpm install` | Install dependencies |
| `pnpm run build` | Build the application |

> Keep a copy of the approved configuration before making changes.

> [!NOTE]
> This alert describes a documented prerequisite.

## Configuration

```json
{
  "name": "markdown-core",
  "private": true
}
```

```bash
# Preserve indentation and intentionally long lines
pnpm run build --filter markdown-core --reporter append-only --configuration production --output-directory build-artifacts

  echo "Ready"
```

---

[^release]: Release notes are reviewed before publication.
