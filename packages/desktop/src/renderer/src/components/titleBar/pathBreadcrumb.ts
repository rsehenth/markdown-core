/** Every directory of a native path, root first; the filename is rendered separately. */
export const pathBreadcrumb = (pathname: string, separator: string): string[] => {
  if (!pathname) return []
  const directories = pathname.split(separator).filter((token) => token).slice(0, -1)
  if (separator === '\\' && pathname.startsWith('\\\\')) {
    return [`\\\\${directories.slice(0, 2).join(separator)}`, ...directories.slice(2)]
  }
  return pathname.startsWith(separator) ? [separator, ...directories] : directories
}
