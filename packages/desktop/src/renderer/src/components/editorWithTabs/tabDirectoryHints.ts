interface NamedTab {
  id: string
  filename: string
  pathname?: string | null
}

/** For same-named tabs, the shortest parent-directory suffix that tells each one apart. */
export const tabDirectoryHints = (
  tabs: readonly NamedTab[],
  separator: string
): Map<string, string> => {
  const parentsOf = (tab: NamedTab): string[] =>
    (tab.pathname ?? '').split(separator).filter(Boolean).slice(0, -1)
  const hints = new Map<string, string>()
  for (const tab of tabs) {
    const parents = parentsOf(tab)
    const namesakes = tabs.filter((other) => other !== tab && other.filename === tab.filename)
    if (!parents.length || !namesakes.length) continue
    const others = namesakes.map(parentsOf)
    const suffix = (segments: string[], depth: number): string =>
      segments.slice(-depth).join(separator)
    let depth = 1
    while (
      depth < parents.length &&
      others.some((other) => suffix(other, depth) === suffix(parents, depth))
    ) depth++
    hints.set(tab.id, suffix(parents, depth))
  }
  return hints
}
