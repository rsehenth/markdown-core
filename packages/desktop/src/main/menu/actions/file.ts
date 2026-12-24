import { safeExternalUrl } from '../../ipc/externalUrl'
import { isImagePath, isLocalAbsolutePath, resolveDocumentResource } from '../../ipc/localAccess'
import { emitInternalChannel } from '../../utils/internalIpc'
import { handleRendererMessage, onRendererMessage } from '../../ipc/trusted'

import { stat } from 'fs/promises'
import path from 'path'
import {
  BrowserWindow,
  app,
  dialog,
  shell,
  type IpcMainEvent,
  type MenuItem,
  type WebContents
} from 'electron'
import log from 'electron-log'
import { isDirectory, isFile } from 'common/filesystem'
import {
  ALL_MARKDOWN_ENGINE_EXTENSIONS,
  CONFIG_EXTENSIONS,
  MARKDOWN_EXTENSIONS,
  PLAIN_TEXT_EXTENSIONS,
  isMarkdownFile
} from 'common/filesystem/paths'
import { checkUpdates, userSetting } from './marktext'
import { COMMANDS } from '../../commands'
import type { CommandManager } from '../../commands'
import { EXTENSION_HASN, PANDOC_EXTENSIONS } from '../../config'
import { normalizeAndResolvePath, resolveLocalLinkTarget, writeFile } from '../../filesystem'

import { documentWrites } from '../../filesystem/documentWrites'
import { writeMarkdownFile } from '../../filesystem/markdown'
import { getPath } from '../../utils'
import pandoc, {
  PANDOC_EXPORT_FORMATS,
  formatLinksMedia,
  getPandocLanguage,
  getPandocReader,
  getReaderExtensions,
  listLinkedMedia,
  shouldMirrorMedia
} from '../../utils/pandoc'
import { t, getCurrentLanguage } from '../../i18n'
import type { PandocExportPayload, TabOptions } from '@shared/types/files'
import type { LogExportRequest } from '@shared/types/ipc'

export interface ManagedFileActions {
  rename(id: string, pathname: string): Promise<void>
  move(id: string): Promise<void>
}
export type ManagedFileActionsProvider = (sender: WebContents) => ManagedFileActions | undefined
let managedFileActions: ManagedFileActionsProvider = () => undefined

type Win = BrowserWindow | null | undefined

interface PageOptions {
  pageSize?: string
  pageSizeWidth?: number
  pageSizeHeight?: number
  isLandscape?: boolean
}

const getExportExtensionFilter = (type: string): Electron.FileFilter[] | undefined => {
  if (type === 'pdf') {
    return [
      {
        name: 'Portable Document Format',
        extensions: ['pdf']
      }
    ]
  } else if (type === 'styledHtml') {
    return [
      {
        name: 'Hypertext Markup Language',
        extensions: ['html']
      }
    ]
  }

  return undefined
}

const getPdfPageOptions = (options?: PageOptions): Record<string, unknown> => {
  if (!options) {
    return {}
  }

  const { pageSize, pageSizeWidth, pageSizeHeight, isLandscape } = options
  if (pageSize === 'custom' && pageSizeWidth && pageSizeHeight) {
    return {
      // Note: mm to microns
      pageSize: { height: pageSizeHeight * 1000, width: pageSizeWidth * 1000 },
      landscape: !!isLandscape
    }
  } else {
    return { pageSize, landscape: !!isLandscape }
  }
}

interface ExportPayload {
  type: string
  content?: string
  pathname?: string
  title?: string
  pageOptions?: PageOptions
}

/** A title or heading can carry a slash, a basename what the OS refuses; empty is `Untitled`. */
const sanitizeFilename = (name?: string): string =>
  (name || '').replace(/[/\\:*?"<>|]/g, '-').trim() || 'Untitled'

const handleResponseForExport = async(e: IpcMainEvent, payload: ExportPayload): Promise<void> => {
  const { type, content, pathname, title, pageOptions } = payload
  const win = BrowserWindow.fromWebContents(e.sender)
  if (!win) {
    return
  }
  const extension = (EXTENSION_HASN as Record<string, string>)[type]
  const dirname = pathname ? path.dirname(pathname) : getPath('documents')
  const nakedFilename = sanitizeFilename(pathname ? path.basename(pathname, '.md') : title)

  const defaultPath = path.join(dirname, `${nakedFilename}${extension}`)
  const { filePath, canceled } = await dialog.showSaveDialog(win, {
    defaultPath,
    filters: getExportExtensionFilter(type)
  })

  if (filePath && !canceled) {
    try {
      await assertExportDestination(pathname, filePath)
      if (type === 'pdf') {
        // Generate PDF bookmarks from tagged h1–h6 structure (#2989).
        const options: Electron.PrintToPDFOptions = {
          printBackground: true,
          generateTaggedPDF: true,
          generateDocumentOutline: true
        }
        Object.assign(options, getPdfPageOptions(pageOptions))
        const data = await win.webContents.printToPDF(options)
        removePrintServiceFromWindow(win)
        await writeFile(filePath, data, extension, 'binary')
      } else {
        if (!content) {
          throw new Error('No HTML content found.')
        }
        await writeFile(filePath, content, extension, 'utf8')
      }
      win.webContents.send('mt::export-success', { type, filePath })
    } catch (err) {
      log.error('Error while exporting:', err)
      const ERROR_MSG =
        (err instanceof Error && err.message) || `Error happened when export ${filePath}`
      win.webContents.send('mt::show-notification', {
        title: 'Export failure',
        type: 'error',
        message: ERROR_MSG
      })
    }
  } else {
    if (type === 'pdf') {
      removePrintServiceFromWindow(win)
    }
  }
}

/** Bodies are HTML and pandoc echoes document text into them, so escape first. */
const escapeNotificationText = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const MAX_PANDOC_WARNING_LINES = 5

// The first few warning lines plus a count of the rest — pandoc prints one per link.
const summarizePandocWarnings = (warnings: string): string => {
  const lines = warnings
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  const shown = lines.slice(0, MAX_PANDOC_WARNING_LINES).map(escapeNotificationText)
  const hidden = lines.length - MAX_PANDOC_WARNING_LINES
  if (hidden > 0) {
    shown.push(escapeNotificationText(t('dialog.exportWarningMore', { count: hidden })))
  }

  // The body is HTML, so pandoc's line-per-warning output needs explicit breaks.
  return shown.join('<br>')
}

const handlePandocExport = async(e: IpcMainEvent, payload: PandocExportPayload): Promise<void> => {
  const win = BrowserWindow.fromWebContents(e.sender)
  if (!win) return

  const format = PANDOC_EXPORT_FORMATS.find((f) => f.id === payload.target)
  if (!format) {
    log.error(`Unknown pandoc export target: ${payload.target}`)
    return
  }

  const {
    markdown,
    title,
    pathname,
    superSubScript,
    githubAlerts,
    footnote,
    texMathDollars,
    texMathGfm,
    texMathSingleBackslash,
    texMathDoubleBackslash,
    fancyLists
  } = payload
  // The save dialog and pandoc's link resolution both need the document's folder.
  const sourceDir = pathname ? path.dirname(pathname) : undefined
  const stem = sanitizeFilename(pathname ? path.basename(pathname, path.extname(pathname)) : title)
  let filePath = ''
  // Awaited inside the try, so a save the OS refuses becomes a notification.
  try {
    const { filePath: chosen, canceled } = await dialog.showSaveDialog(win, {
      defaultPath: path.join(sourceDir ?? getPath('documents'), `${stem}${format.extension}`),
      filters: [{ name: format.label, extensions: [format.extension.slice(1)] }]
    })
    if (canceled || !chosen || win.isDestroyed()) return
    filePath = chosen
    await assertExportDestination(pathname, filePath)
    // The reader is built once the export is certain: naming `tex_math_gfm` needs pandoc
    // to have answered `--list-extensions`, and a cancelled dialog should not pay for it.
    const reader = getPandocReader(
      {
        superSubScript: superSubScript === true,
        githubAlerts: githubAlerts === true,
        footnotes: footnote === true,
        texMathDollars: texMathDollars === true,
        texMathGfm: texMathGfm === true,
        texMathSingleBackslash: texMathSingleBackslash === true,
        texMathDoubleBackslash: texMathDoubleBackslash === true,
        fancyLists: fancyLists === true
      },
      await getReaderExtensions()
    )
    // The plain-text writers keep images as links, so the pictures are mirrored along.
    const linksMedia = formatLinksMedia(format.target)
    const media = linksMedia ? await listLinkedMedia(markdown, reader) : []

    const { warnings } = await pandoc.toFile(format.target, filePath, markdown, {
      cwd: sourceDir,
      resourcePath: sourceDir,
      mirrorMedia: linksMedia && shouldMirrorMedia(media, sourceDir, filePath),
      reader,
      // Only EPUB takes a title, for its title page; `lang` is the app's, not the spawn locale.
      metadata: {
        ...(format.target === 'epub3' ? { title: title || stem } : {}),
        lang: getPandocLanguage(getCurrentLanguage())
      }
    })

    // Pandoc can exit successfully after replacing unreadable images with alt text; surface its nonblank warnings.
    const message = summarizePandocWarnings(warnings)
    if (message && !win.isDestroyed()) {
      log.warn(`pandoc export warnings for ${filePath}:`, warnings)
      win.webContents.send('mt::show-notification', {
        title: t('dialog.exportWarning'),
        type: 'warning',
        message
      })
    }
    // Whether or not the pictures could be mirrored, the notice has to say they are links.
    if (!win.isDestroyed()) {
      win.webContents.send('mt::export-success', { type: format.id, filePath, linksMedia })
    }
  } catch (err) {
    log.error('Error while exporting with pandoc:', err)
    if (win.isDestroyed()) return
    const ERROR_MSG =
      (err instanceof Error && err.message) || `Error happened when export ${filePath}`
    // pandoc errors run several lines and the body is HTML, so the raw text is the fallback.
    win.webContents.send('mt::show-notification', {
      title: t('editor.export.failed', { type: format.label }),
      type: 'error',
      message: summarizePandocWarnings(ERROR_MSG) || escapeNotificationText(ERROR_MSG)
    })
  }
}

const handleResponseForPrint = async(e: IpcMainEvent): Promise<void> => {
  const win = BrowserWindow.fromWebContents(e.sender)
  if (!win) {
    return
  }
  win.webContents.print({ printBackground: true }, () => {
    removePrintServiceFromWindow(win)
  })
}

const noticePandocNotFound = (win: BrowserWindow, titleKey = 'dialog.importWarning'): void => {
  win.webContents.send('mt::pandoc-not-exists', {
    title: t(titleKey),
    type: 'warning',
    message: t('dialog.installPandoc'),
    time: 10000
  })
}

const openPandocFile = async(windowId: number, pathname: string): Promise<void> => {
  try {
    const data = await pandoc(pathname, 'markdown')
    emitInternalChannel('app-open-markdown-by-id', windowId, data)
  } catch (err) {
    log.error('Error while converting file:', err)
  }
}

const removePrintServiceFromWindow = (win: BrowserWindow): void => {
  win.webContents.send('mt::print-service-clearup')
}

onRendererMessage('mt::response-export', handleResponseForExport as Parameters<typeof onRendererMessage>[1])

onRendererMessage('mt::response-pandoc-export', handlePandocExport as Parameters<typeof onRendererMessage>[1])

onRendererMessage('mt::response-print', handleResponseForPrint as Parameters<typeof onRendererMessage>[1])

onRendererMessage('mt::window::drop', async(e, fileList: string[]) => {
  const win = BrowserWindow.fromWebContents(e.sender)
  if (!win) {
    return
  }
  for (const file of fileList) {
    if (isMarkdownFile(file)) {
      openFileOrFolder(win, file)
      continue
    }

    if (PANDOC_EXTENSIONS.some((ext: string) => file.endsWith(ext))) {
      const existsPandoc = await pandoc.exists()
      if (!existsPandoc) {
        noticePandocNotFound(win)
      } else {
        openPandocFile(win.id, file)
      }
      break
    }
  }
})

interface RenamePayload {
  id: string
  pathname: string
  newPathname: string
}

onRendererMessage('mt::rename', async(e, { id, newPathname }: RenamePayload) => {
  const operations = managedFileActions(e.sender)
  if (operations) await operations.rename(id, newPathname)
})

onRendererMessage('mt::response-file-move-to', async(e, { id }: { id: string; pathname: string }) => {
  const operations = managedFileActions(e.sender)
  if (operations) await operations.move(id)
})

onRendererMessage('mt::ask-for-open-project-in-sidebar', event => {
  addFolder(BrowserWindow.fromWebContents(event.sender))
})

onRendererMessage('mt::cmd-add-folder', event => {
  addFolder(BrowserWindow.fromWebContents(event.sender))
})

interface FormatLinkPayload {
  data: { href?: string; text?: string }
  dirname?: string
  readOnly?: boolean
}

onRendererMessage('mt::format-link-click', async(event, payload: FormatLinkPayload) => {
  if (!payload || typeof payload !== 'object') return
  const { data, dirname, readOnly } = payload
  const raw = data?.href || data?.text
  if (typeof raw !== 'string' || raw.length > 4096) return
  const win = BrowserWindow.fromWebContents(event.sender)
  if (!win) return

  const link = raw.replace(/^<(.+)>$/, '$1')
  const external = safeExternalUrl(link)
  if (external) {
    await shell.openExternal(external)
    return
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(link) && !/^[a-z]:[\\/]/i.test(link)) return
  const base = typeof dirname === 'string' && isLocalAbsolutePath(dirname) ? dirname : ''
  const { pathname, anchor } = resolveLocalLinkTarget(link, base, isLocalAbsolutePath)
  const target = await resolveDocumentResource(event.sender, pathname)
  if (!target || !(await stat(target)).isFile()) return
  if (isMarkdownFile(target)) {
    openFileOrFolder(win, target, { anchor, readOnly: readOnly === true })
    return
  }
  // SVG stays in image preview. The OS may open it as an active document.
  const extension = path.extname(target).toLowerCase()
  if ((isImagePath(target) && extension !== '.svg') || extension === '.pdf') {
    await shell.openPath(target)
  }
})

onRendererMessage('mt::cmd-open-file', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender)
  openFile(win)
})

onRendererMessage('mt::cmd-new-editor-window', () => {
  newEditorWindow()
})

onRendererMessage('mt::cmd-open-folder', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender)
  openFolder(win)
})

onRendererMessage('mt::cmd-close-window', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender)
  if (win) {
    win.close()
  }
})

onRendererMessage('mt::cmd-import-file', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender)
  if (win) {
    importFile(win)
  }
})

export const exportFile = (win: Win, type: string): void => {
  if (win && win.webContents) {
    win.webContents.send('mt::show-export-dialog', type)
  }
}

// Pandoc needs Markdown and an output path; renderer HTML/PDF export uses rendered HTML instead.
export const exportWithPandoc = async(win: Win, target: string): Promise<void> => {
  if (!win || !win.webContents) return
  if (!(await pandoc.exists())) return noticePandocNotFound(win, 'dialog.exportWarning')
  win.webContents.send('mt::export-with-pandoc', target)
}

export const importFile = async(win: BrowserWindow | null): Promise<void> => {
  if (!win) {
    return
  }
  const existsPandoc = await pandoc.exists()

  if (!existsPandoc) {
    noticePandocNotFound(win)
    return
  }

  const { filePaths } = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [
      {
        name: 'All Files',
        extensions: [...PANDOC_EXTENSIONS]
      }
    ]
  })

  if (filePaths && filePaths[0]) {
    openPandocFile(win.id, filePaths[0])
  }
}

export const printDocument = (win: Win): void => {
  if (win) {
    win.webContents.send('mt::show-export-dialog', 'print')
  }
}

export const openFile = async(win: BrowserWindow | null): Promise<void> => {
  if (!win) {
    return
  }
  const { filePaths } = await dialog.showOpenDialog(win, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Supported documents',
        extensions: [...MARKDOWN_EXTENSIONS]
      },
      {
        name: 'Markdown documents',
        extensions: [...ALL_MARKDOWN_ENGINE_EXTENSIONS]
      },
      {
        name: 'Plain text and logs',
        extensions: [...PLAIN_TEXT_EXTENSIONS]
      },
      {
        name: 'Configuration files',
        extensions: [...CONFIG_EXTENSIONS]
      }
    ]
  })

  if (Array.isArray(filePaths) && filePaths.length > 0) {
    emitInternalChannel('app-open-files-by-id', win.id, filePaths)
  }
}

const folderDialogs = new Set<number>()

export const addFolder = async(win: Win): Promise<void> => {
  if (!win || folderDialogs.has(win.id)) return
  folderDialogs.add(win.id)
  try {
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: t('menu.file.addFolder'),
      properties: ['openDirectory', 'createDirectory']
    })
    if (!win.isDestroyed() && filePaths?.[0]) {
      emitInternalChannel('app-add-directory-by-id', win.id, filePaths[0])
    }
  } catch (error) {
    log.error('Unable to choose a project folder:', error)
    if (!win.isDestroyed()) win.webContents.send('mt::show-notification', {
      title: t('menu.file.addFolder'), type: 'error', message: String(error)
    })
  } finally {
    folderDialogs.delete(win.id)
  }
}

export const openFolder = async(win: BrowserWindow | null): Promise<void> => {
  if (!win) {
    return
  }
  const { filePaths } = await dialog.showOpenDialog(win, {
    properties: ['openDirectory', 'createDirectory']
  })

  if (filePaths && filePaths[0]) {
    openFileOrFolder(win, filePaths[0])
  }
}

export const openFileOrFolder = (
  win: BrowserWindow,
  pathname: string,
  options: TabOptions = {}
): void => {
  const resolvedPath = normalizeAndResolvePath(pathname)
  if (isFile(resolvedPath)) {
    emitInternalChannel('app-open-file-by-id', win.id, resolvedPath, options)
  } else if (isDirectory(resolvedPath)) {
    emitInternalChannel('app-open-directory-by-id', win.id, resolvedPath)
  } else {
    console.error(`[ERROR] Cannot open unknown file: "${resolvedPath}"`)
  }
}

export const newBlankTab = (win: Win): void => {
  if (win && win.webContents) {
    win.webContents.send('mt::new-untitled-tab')
  }
}

export const newEditorWindow = (): void => {
  emitInternalChannel('app-create-editor-window')
}

export const closeTab = (win: Win): void => {
  if (win && win.webContents) {
    win.webContents.send('mt::editor-close-tab')
  }
}

export const closeWindow = (win: Win): void => {
  if (win) {
    win.close()
  }
}

export const save = (win: Win): void => {
  if (win && win.webContents) {
    win.webContents.send('mt::editor-ask-file-save')
  }
}

export const saveAs = (win: Win): void => {
  if (win && win.webContents) {
    win.webContents.send('mt::editor-ask-file-save-as')
  }
}

export const exportPDF = (win: Win): void => {
  if (win && win.webContents) {
    exportFile(win, 'pdf')
  }
}

export const autoSave = (menuItem: MenuItem, _browserWindow: BrowserWindow | undefined): void => {
  const { checked } = menuItem
  emitInternalChannel('set-user-preference', { autoSave: checked })
}

export const moveTo = (win: Win): void => {
  if (win && win.webContents) {
    win.webContents.send('mt::editor-move-file')
  }
}

export const rename = (win: Win): void => {
  if (win && win.webContents) {
    win.webContents.send('mt::editor-rename-file')
  }
}

export const clearRecentlyUsed = (): void => {
  emitInternalChannel('menu-clear-recently-used')
}

export const loadFileCommands = (
  commandManager: CommandManager,
  getManagedActions: ManagedFileActionsProvider = () => undefined
): void => {
  managedFileActions = getManagedActions
  commandManager.add(COMMANDS.FILE_CHECK_UPDATE, checkUpdates)
  commandManager.add(COMMANDS.FILE_CLOSE_TAB, closeTab)
  commandManager.add(COMMANDS.FILE_CLOSE_WINDOW, closeWindow)
  commandManager.add(COMMANDS.FILE_EXPORT_FILE, exportFile)
  commandManager.add(COMMANDS.FILE_IMPORT_FILE, importFile)
  commandManager.add(COMMANDS.FILE_MOVE_FILE, moveTo)
  commandManager.add(COMMANDS.FILE_NEW_FILE, newEditorWindow)
  commandManager.add(COMMANDS.FILE_NEW_TAB, newBlankTab)
  commandManager.add(COMMANDS.FILE_OPEN_FILE, openFile)
  commandManager.add(COMMANDS.FILE_OPEN_FOLDER, openFolder)
  commandManager.add(COMMANDS.FILE_ADD_FOLDER, addFolder)
  commandManager.add(COMMANDS.FILE_PREFERENCES, userSetting)
  commandManager.add(COMMANDS.FILE_PRINT, printDocument)
  commandManager.add(COMMANDS.FILE_QUIT, app.quit)
  commandManager.add(COMMANDS.FILE_RENAME_FILE, rename)
  commandManager.add(COMMANDS.FILE_SAVE, save)
  commandManager.add(COMMANDS.FILE_SAVE_AS, saveAs)
  commandManager.add(COMMANDS.FILE_EXPORT_FILE_PDF, exportPDF)
}

const documentOwners = new Set<number>()
function registerDocumentOwner(sender: WebContents): void {
  if (documentOwners.has(sender.id)) return
  documentOwners.add(sender.id)
  sender.once('destroyed', () => {
    documentOwners.delete(sender.id)
    documentWrites.clearOwner(sender.id)
  })
}
handleRendererMessage('mt::set-document-read-only', async(event, tabId: string, readOnly: boolean) => {
  if (typeof tabId !== 'string' || typeof readOnly !== 'boolean')
    throw new Error('Invalid document mode')
  const owner = event.sender.id
  registerDocumentOwner(event.sender)
  await documentWrites.setReadOnly(owner, tabId, readOnly)
})

async function assertExportDestination(
  source: string | undefined,
  destination: string
): Promise<void> {
  if (!source) return
  if (path.resolve(source) === path.resolve(destination))
    throw new Error(t('readingMode.exportSource'))
  const [left, right] = await Promise.allSettled([stat(source), stat(destination)])
  if (
    left.status === 'fulfilled' &&
    right.status === 'fulfilled' &&
    left.value.dev === right.value.dev &&
    left.value.ino === right.value.ino
  ) {
    throw new Error(t('readingMode.exportSource'))
  }
}

// Writes filtered log lines to a file the user picks, never over the source.
handleRendererMessage('mt::log-analysis::export', async(event, request: LogExportRequest) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  const { content, sourcePathname, filename, encoding, lineEnding, adjustLineEndingOnSave } =
    request ?? {}
  if (
    !win ||
    typeof content !== 'string' ||
    typeof sourcePathname !== 'string' ||
    typeof filename !== 'string' ||
    typeof encoding?.encoding !== 'string' ||
    !['lf', 'crlf'].includes(lineEnding)
  )
    throw new Error('Invalid export request')
  const extension = path.extname(filename) || '.log'
  const name = `${sanitizeFilename(path.basename(filename, path.extname(filename)))}.filtered${extension}`
  const directory = sourcePathname ? path.dirname(sourcePathname) : getPath('documents')
  const { filePath, canceled } = await dialog.showSaveDialog(win, {
    defaultPath: path.join(directory, name)
  })
  if (canceled || !filePath) return false
  await assertExportDestination(sourcePathname, filePath)
  await writeMarkdownFile(filePath, content, {
    encoding,
    lineEnding,
    adjustLineEndingOnSave
  } as Parameters<typeof writeMarkdownFile>[2])
  return true
})

onRendererMessage('mt::forget-document', (event, tabId: string) => {
  registerDocumentOwner(event.sender)
  documentWrites.forget(event.sender.id, tabId)
})
