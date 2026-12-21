export type DocumentMode = 'read' | 'edit' | 'source'

export const documentMode = (readOnly: boolean, sourceCode: boolean): DocumentMode => {
  if (readOnly) return 'read'
  return sourceCode ? 'source' : 'edit'
}

export interface ModeSwitchPorts {
  setReadOnly: (value: boolean) => Promise<void>
  sourceCode: () => boolean
  toggleSourceCode: () => void
}

export const switchDocumentMode = async(
  target: DocumentMode,
  ports: ModeSwitchPorts
): Promise<void> => {
  // Read-only must be released first: the source-mode toggle is ignored while a tab is locked.
  await ports.setReadOnly(target === 'read')
  if (target === 'read') return
  if (ports.sourceCode() !== (target === 'source')) ports.toggleSourceCode()
}

export interface CopyPorts {
  flush: () => void
  markdown: () => string
  crlf: () => boolean
  writeText: (text: string) => Promise<boolean>
}

export const copyDocumentMarkdown = async(ports: CopyPorts): Promise<boolean> => {
  try {
    // Pending editor input has to reach the store before it is read, exactly as on save.
    ports.flush()
    const text = ports.markdown()
    // The store keeps LF; give back the line endings that saving this file would write.
    return await ports.writeText(ports.crlf() ? text.replace(/\r?\n/g, '\r\n') : text)
  } catch {
    return false
  }
}
