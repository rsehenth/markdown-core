import { registerBootInfo } from './bootInfo'
import { registerFsHandlers, type FileOperations } from './fs'
import { registerPathHandlers } from './paths'
import { registerRipgrepHandlers } from './ripgrep'
import { registerUploaderHandlers } from './uploader'
import { registerFontsHandlers } from './fonts'
import { registerShellHandlers } from './shell'
import { registerWindowHandlers } from './window'
import { registerCmdHandlers } from './cmd'
import { registerI18nHandlers } from './i18n'
import { registerDialogHandlers } from './dialog'
import { registerDiagramHandlers } from './diagram'
import { registerLinkHtmlHandler } from './linkHtml'
import { registerImageClipboardHandlers } from './clipboardImage'
import { registerFileAssociationHandlers } from './fileAssociations'

export const registerSandboxIpcHandlers = (
  fileOperations: FileOperations,
  allowRemoteImages: () => boolean,
  getUploader: Parameters<typeof registerUploaderHandlers>[0],
  hasExplicitFileAssociations: () => boolean = () => false
): void => {
  registerBootInfo()
  registerFsHandlers(fileOperations)
  registerPathHandlers()
  registerRipgrepHandlers()
  registerUploaderHandlers(getUploader)
  registerFontsHandlers()
  registerShellHandlers()
  registerWindowHandlers()
  registerCmdHandlers()
  registerI18nHandlers()
  registerDialogHandlers()
  registerDiagramHandlers()
  registerImageClipboardHandlers(allowRemoteImages)
  registerLinkHtmlHandler(allowRemoteImages)
  registerFileAssociationHandlers(hasExplicitFileAssociations)
}
